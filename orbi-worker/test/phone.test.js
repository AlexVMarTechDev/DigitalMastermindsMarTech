import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';
import { offer, phone, purgeCalls, signed, spoken } from '../src/phone.js';
import { phonePrompt } from '../src/phone-prompt.js';

const s = new DatabaseSync(':memory:');
s.exec("CREATE TABLE lines (agent TEXT, client_id TEXT); CREATE TABLE messages (id TEXT PRIMARY KEY, client_id, channel, name, email, phone, company, reason, booked, summary, body, secs, created); INSERT INTO lines VALUES ('ag_dmm','dmm'),('ag_spa','spa')");
const st = (q, a = []) => ({ bind: (...x) => st(q, x), first: async () => s.prepare(q).get(...a) ?? null, run: async () => ({ meta: { changes: Number(s.prepare(q).run(...a).changes) } }) });
const env = { PORTAL_DB: { prepare: (q) => st(q) }, ELEVENLABS_WEBHOOK_SECRET: 'wh', PHONE_TOOL_KEY: 'tool', HUBSPOT_TOKEN: 'hs' };
const json = (d, c = 200) => new Response(JSON.stringify(d), { status: c }), NOW = Date.parse('2026-12-31T20:00:00-05:00');
const sig = (raw, t = Math.floor(NOW / 1000), k = 'wh') => `t=${t},v0=${createHmac('sha256', k).update(`${t}.${raw}`).digest('hex')}`;
const ev = (id, agent, f = {}) => JSON.stringify({ type: 'post_call_transcription', data: { agent_id: agent, conversation_id: id, transcript: [{ role: 'agent', message: 'Hello' }, { role: 'user', message: 'Hi' }, { role: 'agent', message: null }], metadata: { start_time_unix_secs: NOW / 1000, call_duration_secs: 95, phone_call: { external_number: '+15550100' } }, analysis: { transcript_summary: 'Wants help.', data_collection_results: Object.fromEntries(Object.entries({ name: 'Kim Lee', email: 'Kim@Spa.com', ok_to_contact: true, industry: 'med-spas', ...f }).map(([k, value]) => [k, { value }])) } } });
const run = async (path, raw, headers, f) => { const w = [], r = await phone(new Request('https://dmmkt.tech/api/orbi/phone/' + path, { method: 'POST', body: raw, headers }), env, { waitUntil: (p) => w.push(p) }, json, { fetch: f, now: NOW }); await Promise.all(w); return { s: r.status, d: await r.json() }; };

test('a finished call is filed once, under the right client, and HubSpot only gets DMM callers who agreed', async () => {
  const seen = [], f = async (u, o) => { seen.push([u, o.body]); return json(u.includes('search') ? { results: [] } : { id: '9' }); };
  const send = (raw) => run('call', raw, { 'ElevenLabs-Signature': sig(raw) }, f);
  assert.deepEqual((await send(ev('c1', 'ag_dmm'))).d, { ok: true, filed: true }); const n = seen.length; assert.ok(n >= 3);
  await send(ev('c1', 'ag_dmm')); await send(ev('c2', 'ag_spa')); await send(ev('c3', 'ag_dmm', { ok_to_contact: false })); assert.equal(seen.length, n);
  assert.equal((await send(ev('c4', 'nobody'))).d.filed, false);
  const rows = s.prepare('SELECT id, client_id, email, phone, secs, body FROM messages ORDER BY id').all(); assert.deepEqual(rows.map((r) => [r.id, r.client_id]), [['c1', 'dmm'], ['c2', 'spa'], ['c3', 'dmm']]); assert.equal(rows[0].email, 'kim@spa.com'); assert.equal(rows[0].phone, '+15550100'); assert.equal(JSON.parse(rows[0].body).length, 2);
});
test('forged, stale or unsigned calls are refused, and nothing works before the secrets are set', async () => {
  const raw = ev('x', 'ag_dmm'); for (const h of [{}, { 'ElevenLabs-Signature': sig(raw, undefined, 'bad') }, { 'ElevenLabs-Signature': sig(raw, NOW / 1000 - 4000) }, { 'ElevenLabs-Signature': sig(raw + ' ') }]) assert.equal((await run('call', raw, h)).s, 403);
  assert.equal(await signed('', sig(raw), raw, NOW), false); assert.equal((await run('times', '{}', { 'X-Phone-Key': 'no' })).s, 403);
  for (const p of ['call', 'times', 'book']) assert.equal((await worker.fetch(new Request('https://dmmkt.tech/api/orbi/phone/' + p, { method: 'POST', body: '{}', headers: { 'X-Phone-Key': '' } }), {}, { waitUntil() {} })).status, 403);
});
test('open times cross into next month, and only an open time can be booked', async () => {
  const jan = (d, h) => Date.parse(`2027-01-0${d}T${String(h).padStart(2, '0')}:00:00-05:00`), sent = [], slots = [jan(4, 10), jan(4, 11), jan(4, 14), jan(5, 9)];
  const f = async (u, o) => { if (o.method === 'POST') { sent.push(JSON.parse(o.body)); return json({ calendarEventId: '1' }); } return json({ linkAvailability: { linkAvailabilityByDuration: u.includes('monthOffset=1') ? { 1800000: { availabilities: slots.map((x) => ({ startMillisUtc: x })) } } : {} } }); }, k = { 'X-Phone-Key': 'tool' };
  const t = (await run('times', '{}', k, f)).d.times; assert.deepEqual(t.map((x) => x.start), [slots[0], slots[2], slots[3]]); assert.equal(t[0].say, 'Monday, January 4 at 10 AM Eastern');
  const book = (b) => run('book', JSON.stringify({ first_name: 'Kim', last_name: 'Lee', email: 'kim@spa.com', ...b }), k, f).then((r) => r.d);
  assert.equal((await book({ start: jan(4, 12) })).ok, false); assert.equal((await book({ start: slots[0], email: 'kim' })).ok, false); assert.equal(sent.length, 0);
  assert.equal((await book({ start: String(slots[1]) })).ok, true); assert.equal(sent[0].startTime, slots[1]); assert.equal(sent[0].duration, 1800000);
  const down = (await run('times', '{}', k, async () => json({ message: 'no scope' }, 403))).d; assert.equal(down.ok, false); assert.match(down.say, /team will confirm/);
  assert.equal(offer([]).length, 0); assert.match(spoken(slots[2]), /2 PM/);
});
test('old calls are deleted, and the prompt carries the shared knowledge and the disclosures', async () => {
  await purgeCalls(env, NOW + 366 * 864e5); assert.equal(s.prepare('SELECT COUNT(*) n FROM messages').get().n, 0);
  const p = phonePrompt('Ava'); assert.match(p, /You are an AI/); assert.match(p, /Lead Response Agent/); assert.match(p, /Foundation/);
});
test('texting: only a clear yes with a US number is recorded, with the exact words, once', async () => {
  const { WORDS, e164 } = await import('../src/texting.js'), fs = await import('node:fs');
  assert.equal(e164('(973) 555-0100'), '+19735550100'); for (const x of ['', '123', '+44 20 7946 0958', '073 555 0100']) assert.equal(e164(x), '');
  const post = (b, origin = 'https://dmmkt.tech') => worker.fetch(new Request('https://dmmkt.tech/api/orbi/texting', { method: 'POST', body: JSON.stringify(b), headers: { Origin: origin } }), { ...env, ALLOWED_ORIGINS: 'https://dmmkt.tech' }, { waitUntil() {} }).then((r) => r.status);
  assert.equal(await post({ agree: true, phone: '973-555-0100', email: 'K@x.com', page: '/customer-calculator' }), 200);
  for (const b of [{ agree: 'true', phone: '973-555-0100' }, { phone: '973-555-0100' }, { agree: true, phone: '5' }]) assert.equal(await post(b), 400); assert.equal(await post({ agree: true, phone: '973-555-0100' }, 'https://evil.com'), 403);
  for (const [id, f] of [['t1', { ok_to_text: true, phone: '973 555 0111' }], ['t1', { ok_to_text: true, phone: '973 555 0111' }], ['t2', { ok_to_text: false, phone: '973 555 0112' }], ['t3', { ok_to_text: true, phone: '' }]]) { const raw = ev(id, 'ag_spa', f); await run('call', raw, { 'ElevenLabs-Signature': sig(raw) }); }
  const rows = s.prepare('SELECT client_id, phone, source, words FROM text_consent ORDER BY phone').all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [{ client_id: 'dmm', phone: '+19735550100', source: 'form', words: WORDS.form.text }, { client_id: 'spa', phone: '+19735550111', source: 'call', words: WORDS.call.text }]);
  assert.ok(fs.readFileSync(new URL('../../customer-calculator.html', import.meta.url), 'utf8').includes(WORDS.form.text)); assert.ok(phonePrompt('Ava').includes(WORDS.call.text));
});
