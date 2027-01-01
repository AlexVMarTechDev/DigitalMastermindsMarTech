// DMM client portal. Every request is checked against Cloudflare Access, and every query is
// limited to the signed-in person's own client.
import { configured, isAdmin, signedInEmail } from './auth.js';
import { apiUsage } from './usage.js';
import { board } from './clickup.js';
import { PM, TABLES, ensure } from './schema.js';

const SAFE = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow',
  'Strict-Transport-Security': 'max-age=31536000', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const page = (title, words, status, link = '') => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0620;color:#f6f2ff;font:17px/1.55 system-ui,sans-serif;text-align:center}main{padding:24px;max-width:460px}h1{font-size:28px;margin:0 0 10px}p{color:#cdbdf0}a{color:#c9b6f5}</style></head><body><main><h1>${title}</h1><p>${words}</p>${link}</main></body></html>`, { status, headers: { ...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }

async function who(email, env) {
  if (isAdmin(email, env)) return { email, admin: true, role: 'admin', name: email.split('@')[0].replace(/^./, (c) => c.toUpperCase()) };
  const t = await env.DB.prepare('SELECT * FROM team WHERE email = ?').bind(email).first();
  if (t) return t.active ? { email, admin: false, pm: true, role: 'pm', name: t.name } : null;
  const m = await env.DB.prepare('SELECT m.*, c.active FROM members m JOIN clients c ON c.id = m.client_id WHERE m.email = ?').bind(email).first();
  return m && m.active ? { email, admin: false, role: m.role, name: m.name, client: m.client_id } : null;
}

async function clientData(env, cid, me) {
  const c = await env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(cid).first();
  if (!c || (me.pm && !c.active)) throw new Bad('Not found', 404);
  const owner = me.admin || me.role === 'owner';
  const list = async (t, order = 'created') => (await env.DB.prepare(`SELECT * FROM ${t} WHERE client_id = ? ORDER BY ${order} LIMIT 200`).bind(cid).all()).results;
  const out = { client: { id: c.id, name: c.name, plan: c.plan, stage: c.stage, logo: c.logo, color: c.color, ...(owner ? { fee: c.fee } : {}) }, approvals: await list('approvals', 'created DESC'), meters: await list('meters'), files: await list('files', 'created DESC') };
  out.work = (await env.DB.prepare(`SELECT * FROM work WHERE client_id = ?${me.admin ? '' : ' AND private = 0'} ORDER BY project, state = 'done', due = '', due, created LIMIT 500`).bind(cid).all()).results;
  // Messages hold callers' details: the client's own people and admins read them, project managers don't.
  if (!me.pm) { out.messages = (await env.DB.prepare('SELECT id, channel, name, email, phone, company, reason, booked, summary, secs, state, created FROM messages WHERE client_id = ? ORDER BY created DESC LIMIT 200').bind(cid).all()).results; out.lines = (await list('lines')).map((l) => (me.admin ? l : { id: l.id, label: l.label })); }
  const people = await list('members', 'role, name');
  out.owner = (people.find((p) => p.role === 'owner') || {}).name || '';
  if (owner) { out.invoices = await list('invoices', 'created DESC'); out.members = people; out.requests = await list('requests', 'created DESC'); } else out.meters.forEach((m) => { m.offers = ''; });
  if (me.admin) { out.client.note = c.note; out.client.active = c.active; out.log = (await list('log', 'created DESC')).slice(0, 40); }
  return out;
}

const log = (env, cid, email, what) => env.DB.prepare('INSERT INTO log (id, client_id, who, what, created) VALUES (?,?,?,?,?)').bind(id(), cid, email, what.slice(0, 300), now());

async function api(request, env, url, me) {
  const path = url.pathname.slice(5);
  if (request.method === 'GET') {
    if (path === 'me') return json({ name: me.name, email: me.email, role: me.role, client: me.client || null, clients: me.admin || me.pm ? (await env.DB.prepare(`SELECT c.id, c.name, c.plan, c.stage, c.active, c.logo, c.color, (SELECT COUNT(*) FROM approvals a WHERE a.client_id = c.id AND a.state = 'open') waiting, (SELECT COUNT(*) FROM requests r WHERE r.client_id = c.id AND r.state = 'new') requests, ${me.admin ? "(SELECT COUNT(*) FROM messages x WHERE x.client_id = c.id AND x.state = 'new') messages, " : ''}(SELECT COUNT(*) FROM work w WHERE w.client_id = c.id AND w.state != 'done'${me.admin ? '' : ' AND w.private = 0'}) tasks, (SELECT MAX(l.created) FROM log l WHERE l.client_id = c.id) moved FROM clients c ORDER BY c.active DESC, c.name`).all()).results.filter((c) => me.admin || c.active).map((c) => { if (me.pm) delete c.requests; return c; }) : undefined, team: me.admin ? (await env.DB.prepare('SELECT * FROM team ORDER BY name').all()).results : undefined });
    if (path === 'client') {
      const cid = me.admin || me.pm ? url.searchParams.get('id') || '' : me.client;
      return json(await clientData(env, cid, me));
    }
    if (path === 'message' && !me.pm) {
      const m = await env.DB.prepare(`SELECT body FROM messages WHERE id = ?${me.admin ? '' : ' AND client_id = ?'}`).bind(url.searchParams.get('id') || '', ...(me.admin ? [] : [me.client])).first();
      if (!m) throw new Bad('Not found', 404);
      return json({ body: JSON.parse(m.body) });
    }
    if (path === 'board' && me.admin) return json(await board(env, url.searchParams.has('fresh')));
    if (path === 'usage' && me.admin) return json({ live: await apiUsage(env, url.searchParams.has('fresh')), services: (await env.DB.prepare('SELECT * FROM services ORDER BY name').all()).results });
    throw new Bad('Not found', 404);
  }
  if (request.method !== 'POST') throw new Bad('Not allowed', 405);
  if (request.headers.get('Origin') !== url.origin || !/^application\/json/.test(request.headers.get('Content-Type') || '')) throw new Bad('Not allowed', 403);
  const raw = await request.text();
  if (raw.length > (me.admin ? 260000 : 20000)) throw new Bad('Too large', 413);
  let b; try { b = JSON.parse(raw); } catch { throw new Bad('Bad request'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Bad('Bad request');

  if (path === 'message' && !me.pm) {
    const mid = String(b.id || ''), mine = me.admin ? [] : [me.client], where = `WHERE id = ?${me.admin ? '' : ' AND client_id = ?'}`;
    if (!['new', 'done', 'delete'].includes(b.state)) throw new Bad('Bad request');
    if (b.state === 'delete' && me.role === 'staff') throw new Bad('Only an owner can delete a message', 403);
    const m = await env.DB.prepare(`SELECT client_id FROM messages ${where}`).bind(mid, ...mine).first();
    if (!m) throw new Bad('Not found', 404);
    await env.DB.batch([b.state === 'delete' ? env.DB.prepare(`DELETE FROM messages ${where}`).bind(mid, ...mine) : env.DB.prepare(`UPDATE messages SET state = ? ${where}`).bind(b.state, mid, ...mine), ...(b.state === 'delete' ? [log(env, m.client_id, me.email, 'Deleted a message')] : [])]);
    return json({ ok: true });
  }

  if (path === 'decide' || path === 'ask') {
    if (me.role !== 'owner') throw new Bad('Only an owner can do this', 403);
    if (path === 'decide') {
      if (!['ok', 'change'].includes(b.state)) throw new Bad('Bad request');
      const note = String(b.comment || '').trim().slice(0, 1000);
      if (b.state === 'change' && !note) throw new Bad('Say what you would like changed');
      const a = await env.DB.prepare("SELECT title FROM approvals WHERE id = ? AND client_id = ? AND state = 'open'").bind(String(b.id), me.client).first();
      if (!a) throw new Bad('That item is already decided', 409);
      await env.DB.batch([env.DB.prepare("UPDATE approvals SET state = ?, comment = ?, decided_by = ?, decided_at = ? WHERE id = ? AND client_id = ? AND state = 'open'").bind(b.state, note, me.name, now(), String(b.id), me.client), log(env, me.client, me.email, `${b.state === 'ok' ? 'Approved' : 'Asked for a change to'} ${a.title}`)]);
      return json({ ok: true });
    }
    let title;
    if (b.meter) {
      const m = await env.DB.prepare('SELECT label, offers FROM meters WHERE id = ? AND client_id = ?').bind(String(b.meter), me.client).first();
      const offer = m && m.offers.split('\n').map((s) => s.trim()).filter(Boolean)[Number(b.offer)];
      if (!offer) throw new Bad('That offer has changed. Reload the page.', 409);
      title = `${m.label}: ${offer}`;
    } else title = `Add a person: ${String(b.person || '').trim().slice(0, 200)}`;
    if (!b.meter && !String(b.person || '').trim()) throw new Bad('Add their name and email');
    const open = await env.DB.prepare("SELECT COUNT(*) n, SUM(title = ?) same FROM requests WHERE client_id = ? AND state = 'new'").bind(title, me.client).first();
    if (open.same) throw new Bad('You already asked for this. DMM will confirm it.', 409);
    if (open.n >= 20) throw new Bad('You have many open requests. DMM will answer those first.', 429);
    await env.DB.batch([env.DB.prepare('INSERT INTO requests (id, client_id, title, asked_by, created) VALUES (?,?,?,?,?)').bind(id(), me.client, title, me.name, now()), log(env, me.client, me.email, `Asked for ${title}`)]);
    return json({ ok: true });
  }

  if (!me.admin && !(me.pm && path === 'save' && Object.hasOwn(PM, b.table))) throw new Bad('Not allowed', 403);
  const rules = Object.hasOwn(TABLES, b.table) && TABLES[b.table];
  if (!rules) throw new Bad('Bad request');
  const top = ['clients', 'team', 'services'].includes(b.table);
  const cid = b.table === 'clients' ? String(b.id || '') : top ? '' : String(b.client || '');
  if (me.pm) {
    if (b.table === 'clients' && !b.id) throw new Bad('Not allowed', 403);
    if (Object.keys(b.data || {}).some((k) => !PM[b.table].includes(k)) || (b.table === 'approvals' && b.data && 'state' in b.data && b.data.state !== 'open')) throw new Bad('Only an admin can change that', 403);
  }
  if ((!top || me.pm) && !(await env.DB.prepare(`SELECT id FROM clients WHERE id = ?${me.pm ? ' AND active = 1' : ''}`).bind(cid).first())) throw new Bad('Not found', 404);
  if (me.pm && b.table === 'work' && b.id && !(await env.DB.prepare('SELECT id FROM work WHERE id = ? AND client_id = ? AND private = 0').bind(String(b.id), cid).first())) throw new Bad('Not found', 404);
  const scope = top ? '' : ' AND client_id = ?';
  if (path === 'delete') {
    if (b.table === 'services') { await env.DB.prepare('DELETE FROM services WHERE id = ?').bind(String(b.id)).run(); return json({ ok: true }); }
    if (top) throw new Bad('Turn access off instead of deleting it');
    await env.DB.batch([env.DB.prepare(`DELETE FROM ${b.table} WHERE id = ? AND client_id = ?`).bind(String(b.id), cid), log(env, cid, me.email, `Deleted from ${b.table}`)]);
    return json({ ok: true });
  }
  if (path !== 'save') throw new Bad('Not found', 404);
  const set = {};
  for (const [k, check] of Object.entries(rules)) if (b.data && k in b.data) { try { set[k] = check(b.data[k]); } catch { throw new Bad(`Check the ${k === 'url' ? 'link (it must start with https://)' : k} field`); } }
  if ((b.table === 'members' || b.table === 'team') && set.email && (isAdmin(set.email, env) || await env.DB.prepare(`SELECT id FROM ${b.table === 'team' ? 'members' : 'team'} WHERE email = ?`).bind(set.email).first())) throw new Bad('That email already belongs to someone in the portal', 409);
  const keys = Object.keys(set);
  if (!keys.length) throw new Bad('Nothing to save');
  try {
    if (b.id) {
      const r = await env.DB.prepare(`UPDATE ${b.table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?${scope}`).bind(...keys.map((k) => set[k]), String(b.id), ...(scope ? [cid] : [])).run();
      if (!r.meta.changes) throw new Bad('Not found', 404);
      await log(env, cid, me.email, `Updated ${b.table}`).run();
      return json({ ok: true, id: b.id });
    }
    if (b.table === 'requests') throw new Bad('Bad request');
    const need = { clients: ['name'], members: ['email', 'name', 'role'], approvals: ['title'], meters: ['label', 'unit'], files: ['title', 'url'], work: ['title'], lines: ['label', 'agent'], invoices: ['title'], team: ['email', 'name'], services: ['name'] }[b.table];
    if (need.some((k) => !(k in set))) throw new Bad('Fill in the required fields');
    const nid = id(), cols = ['id', 'created', ...(scope ? ['client_id'] : []), ...keys];
    await env.DB.prepare(`INSERT INTO ${b.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(',')})`).bind(nid, now(), ...(scope ? [cid] : []), ...keys.map((k) => set[k])).run();
    await log(env, b.table === 'clients' ? nid : cid, me.email, `Added to ${b.table}`).run();
    return json({ ok: true, id: nid });
  } catch (e) {
    if (e instanceof Bad) throw e;
    if (/UNIQUE/i.test(String(e.message))) throw new Bad(b.table === 'lines' ? 'That phone agent is already connected to a client' : 'That email already belongs to someone in the portal', 409);
    throw e;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (!configured(env)) return page('The client portal opens soon', 'We’re finishing the secure sign-in. If you need something now, email support@dmmkt.tech.', 503);
      const email = await signedInEmail(request, env);
      if (!email) return url.pathname.startsWith('/api/') ? json({ error: 'Please sign in again' }, 401) : page('Please sign in', 'Open the portal again to get a sign-in code.', 403, '<p><a href="/cdn-cgi/access/logout">Sign in</a></p>');
      await ensure(env.DB);
      const me = await who(email, env);
      if (!me) return url.pathname.startsWith('/api/') ? json({ error: 'No access' }, 403) : page('This email isn’t set up yet', 'You’re signed in, but this email isn’t linked to a client. Ask your Digital Masterminds contact to add it.', 403, '<p><a href="/cdn-cgi/access/logout">Use another email</a></p>');
      if (url.pathname.startsWith('/api/')) return await api(request, env, url, me);
      if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Not allowed' }, 405);
      const r = await env.ASSETS.fetch(request);
      const h = new Headers(r.headers);
      for (const [k, v] of Object.entries(SAFE)) h.set(k, v);
      if (/html/.test(h.get('Content-Type') || '')) h.set('Cache-Control', 'no-store');
      return new Response(r.body, { status: r.status, headers: h });
    } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      console.error('portal', e && e.message);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};
