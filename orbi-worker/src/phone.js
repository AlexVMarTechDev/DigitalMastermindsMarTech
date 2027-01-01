// The phone receptionist. ElevenLabs answers the call; this file gives her open times,
// books meetings in HubSpot, and files each finished call in the client portal.
//
//   POST /api/orbi/phone/times   open meeting times          (X-Phone-Key)
//   POST /api/orbi/phone/book    books one of those times    (X-Phone-Key)
//   POST /api/orbi/phone/call    a finished call             (ElevenLabs-Signature)

import { HubSpot } from './hubspot.js';
import { normalizeVertical } from './pricing.js';
import { saveConsent } from './texting.js';
import { BadRequest } from './validate.js';

const ZONE = 'America/New_York';
const LINKS = '/scheduler/2026-09/meetings/meeting-links/book';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const KEEP_DAYS = 365;
const enc = new TextEncoder();
const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '');
const yes = (v) => v === true || /^(true|yes)$/i.test(String(v));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hmac = async (secret, text) => [...new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
// Compares two digests of the inputs, so timing says nothing about the secret.
const same = async (a, b) => { const k = crypto.randomUUID(), [x, y] = await Promise.all([hmac(k, a), hmac(k, b)]); return x === y; };

export async function signed(secret, header, raw, now = Date.now()) {
  if (!secret || !header) return false;
  const parts = String(header).split(',').map((p) => p.trim().split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  if (!/^\d{9,11}$/.test(t || '') || Math.abs(now / 1000 - Number(t)) > 1800) return false;
  const want = await hmac(secret, `${t}.${raw}`);
  for (const [k, v] of parts) if (k === 'v0' && await same(v || '', want)) return true;
  return false;
}

export const spoken = (ms) => `${new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'long', month: 'long', day: 'numeric' }).format(ms)} at ${new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' }).format(ms).replace(':00', '')} Eastern`;

async function openTimes(env, hs, now) {
  const slug = encodeURIComponent(env.PHONE_MEETING_SLUG || 'digital-masterminds'), want = String((Number(env.PHONE_MEETING_MINUTES) || 30) * 60000);
  const out = []; let length = 0;
  for (const month of [0, 1]) {
    const d = await hs.call('GET', `${LINKS}/availability-page/${slug}?timezone=${encodeURIComponent(ZONE)}&monthOffset=${month}`);
    const by = (d && d.linkAvailability && d.linkAvailability.linkAvailabilityByDuration) || {}, key = by[want] ? want : Object.keys(by)[0];
    if (!key) continue;
    length = Number(key);
    for (const a of by[key].availabilities || []) if (a.startMillisUtc > now + 2 * 3600e3 && a.startMillisUtc < now + 21 * 86400e3) out.push(a.startMillisUtc);
  }
  return { length, times: [...new Set(out)].sort((a, b) => a - b) };
}

// A few choices a caller can hold in their head: one morning and one afternoon a day, over the next days.
export function offer(times, max = 6) {
  const seen = new Set(), out = [];
  for (const ms of times) {
    const k = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'numeric', day: 'numeric', dayPeriod: undefined }).format(ms) + (Number(new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' }).format(ms)) < 12 ? 'a' : 'p');
    if (!seen.has(k)) { seen.add(k); out.push(ms); }
    if (out.length === max) break;
  }
  return out;
}

const field = (d, k) => { const r = ((d.analysis || {}).data_collection_results || {})[k]; return r && typeof r === 'object' ? r.value : r; };

export function readCall(d) {
  const meta = d.metadata || {}, call = meta.phone_call || {}, vars = ((d.conversation_initiation_client_data || {}).dynamic_variables) || {};
  const email = str(field(d, 'email'), 160).toLowerCase();
  return {
    id: str(d.conversation_id, 120), agent: str(d.agent_id, 120),
    name: str(field(d, 'name'), 120), email: EMAIL.test(email) ? email : '', company: str(field(d, 'company'), 160),
    phone: str(call.external_number || vars.system__caller_id || field(d, 'phone'), 40),
    reason: str(field(d, 'reason'), 300), booked: str(field(d, 'appointment'), 160), vertical: normalizeVertical(str(field(d, 'industry'), 40)),
    texts: yes(field(d, 'ok_to_text')) && str(field(d, 'phone') || call.external_number || vars.system__caller_id, 40), consent: yes(field(d, 'ok_to_contact')), summary: str((d.analysis || {}).transcript_summary, 2000),
    secs: Math.max(0, Math.round(Number(meta.call_duration_secs) || 0)),
    created: new Date((Number(meta.start_time_unix_secs) || Date.now() / 1000) * 1000).toISOString(),
    body: JSON.stringify((Array.isArray(d.transcript) ? d.transcript : []).filter((t) => t && t.message).map((t) => ({ who: t.role === 'user' ? 'caller' : 'us', text: str(t.message, 1500) })).slice(0, 200)),
  };
}

async function toHubSpot(env, c, fetchImpl) {
  const [first, ...rest] = c.name.split(/\s+/), hs = new HubSpot(env.HUBSPOT_TOKEN, fetchImpl);
  const props = { email: c.email, ...(first ? { firstname: first } : {}), ...(rest.length ? { lastname: rest.join(' ') } : {}), ...(c.company ? { company: c.company } : {}), ...(c.phone ? { phone: c.phone } : {}) };
  const { id } = await hs.upsertContact(props, c.vertical ? { dmm_vertical: c.vertical } : {});
  await hs.addNote(id, `<p><strong>Phone call answered by the AI receptionist</strong></p><ul>${[['Reason', c.reason], ['Appointment', c.booked || 'not booked'], ['Length', `${Math.ceil(c.secs / 60)} min`]].map(([k, v]) => `<li><strong>${k}:</strong> ${esc(v)}</li>`).join('')}</ul><p>${esc(c.summary)}</p>`);
}

export async function phone(request, env, ctx, json, deps = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '').slice('/api/orbi/phone/'.length), f = deps.fetch || ((...a) => fetch(...a)), now = deps.now || Date.now();
  if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
  if (Number(request.headers.get('Content-Length') || 0) > 2e6) return json({ error: 'Too large' }, 413);
  const raw = await request.text();
  if (raw.length > 2e6) return json({ error: 'Too large' }, 413);

  if (path === 'call') {
    if (!(await signed(env.ELEVENLABS_WEBHOOK_SECRET, request.headers.get('ElevenLabs-Signature'), raw, now))) return json({ error: 'Forbidden' }, 403);
    let e; try { e = JSON.parse(raw); } catch { throw new BadRequest('Invalid JSON'); }
    if (e.type !== 'post_call_transcription' || !e.data) return json({ ok: true });
    const c = readCall(e.data);
    if (!c.id || !c.agent) return json({ ok: true });
    // The line decides whose inbox this is. An agent nobody connected is never guessed at.
    const line = await env.PORTAL_DB.prepare('SELECT client_id FROM lines WHERE agent = ?').bind(c.agent).first();
    if (!line) { console.warn('phone: call from an agent that is not connected to a client'); return json({ ok: true, filed: false }); }
    const r = await env.PORTAL_DB.prepare("INSERT INTO messages (id, client_id, channel, name, email, phone, company, reason, booked, summary, body, secs, created) VALUES (?,?,'call',?,?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING").bind(c.id, line.client_id, c.name, c.email, c.phone, c.company, c.reason, c.booked, c.summary, c.body, c.secs, c.created).run();
    if (r.meta.changes && c.texts) await saveConsent(env, { client: line.client_id, phone: c.texts, email: c.email, source: 'call', page: c.id, id: 'call:' + c.id });
    // Only DMM's own callers go to DMM's HubSpot, and only when they agreed to be contacted.
    if (r.meta.changes && line.client_id === 'dmm' && c.email && c.consent && env.HUBSPOT_TOKEN) ctx.waitUntil(toHubSpot(env, c, f).catch((x) => console.error('phone hubspot', x.message)));
    return json({ ok: true, filed: true });
  }

  if (!env.PHONE_TOOL_KEY || !(await same(request.headers.get('X-Phone-Key') || '', env.PHONE_TOOL_KEY))) return json({ error: 'Forbidden' }, 403);
  let b; try { b = JSON.parse(raw || '{}'); } catch { throw new BadRequest('Invalid JSON'); }
  const sorry = { ok: false, say: 'The calendar is not available right now. Take their name, email and best times, and say the team will confirm.' };
  const hs = new HubSpot(env.HUBSPOT_TOKEN, f);
  try {
    if (path === 'times') {
      const { times } = await openTimes(env, hs, now);
      const list = offer(times).map((ms) => ({ start: ms, say: spoken(ms) }));
      return json(list.length ? { ok: true, times: list } : sorry);
    }
    if (path === 'book') {
      const first = str(b.first_name, 80), last = str(b.last_name, 80), email = str(b.email, 160).toLowerCase(), start = Number(b.start);
      if (!first || !EMAIL.test(email)) return json({ ok: false, say: 'Ask for their first name and a full email address, then read the email back before booking.' });
      const { length, times } = await openTimes(env, hs, now);
      if (!times.includes(start)) return json({ ok: false, say: 'That time is no longer open. Offer one of these instead.', times: offer(times, 3).map((ms) => ({ start: ms, say: spoken(ms) })) });
      await hs.call('POST', `${LINKS}?timezone=${encodeURIComponent(ZONE)}`, { slug: env.PHONE_MEETING_SLUG || 'digital-masterminds', firstName: first, lastName: last || '-', email, startTime: start, duration: length, timezone: ZONE, locale: 'en-us' });
      return json({ ok: true, booked: spoken(start), say: `Booked for ${spoken(start)}.` });
    }
  } catch (e) {
    console.error('phone', path, e.message);
    return json(sorry);
  }
  return json({ error: 'Not found' }, 404);
}

export async function purgeCalls(env, now = Date.now()) {
  if (env.PORTAL_DB) await env.PORTAL_DB.prepare('DELETE FROM messages WHERE created < ?').bind(new Date(now - KEEP_DAYS * 86400e3).toISOString()).run();
}
