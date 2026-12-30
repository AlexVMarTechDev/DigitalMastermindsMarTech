import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import worker from '../src/index.js';

const TEAM = 'https://dmm.cloudflareaccess.com', AUD = 'aud1', O = 'https://portal.dmmkt.tech';
const d1 = () => { const s = new DatabaseSync(':memory:'); const st = (q, a = []) => ({ bind: (...x) => st(q, x), first: async () => s.prepare(q).get(...a) ?? null, all: async () => ({ results: s.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(s.prepare(q).run(...a).changes) } }) }); return { prepare: (q) => st(q), batch: async (l) => { for (const x of l) await x.run(); } }; };
export const env = { TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, ADMIN_EMAILS: 'alex@dmmkt.tech', DB: d1(), ASSETS: { fetch: async () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }) } };
let key, other;
const tok = (email, o = {}) => new SignJWT({ email }).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setIssuer(o.iss || TEAM).setAudience(o.aud || AUD).setIssuedAt().setExpirationTime(o.exp || '1h').sign(o.key || key);
const hit = async (email, path, body, h = {}, o) => { const r = await worker.fetch(new Request(O + path, { method: body ? 'POST' : 'GET', headers: { ...(email ? { 'Cf-Access-Jwt-Assertion': await tok(email, o) } : {}), ...(body ? { Origin: O, 'Content-Type': 'application/json' } : {}), ...h }, body: body && JSON.stringify(body) }), env); return { s: r.status, h: r.headers, d: await r.clone().json().catch(() => r.text()) }; };
const A = 'alex@dmmkt.tech', save = async (table, client, data, id) => (await hit(A, '/api/save', { table, client, data, id })).d.id;
let c1, c2, ap1, ap2, m1;
before(async () => {
  const k = await generateKeyPair('RS256'); key = k.privateKey; other = (await generateKeyPair('RS256')).privateKey;
  const jwk = { ...(await exportJWK(k.publicKey)), kid: 'k', alg: 'RS256', use: 'sig' };
  globalThis.fetch = async () => new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'Content-Type': 'application/json' } });
  c1 = await save('clients', '', { name: 'Spa', fee: 2049, note: 'private' }); c2 = await save('clients', '', { name: 'Arch' });
  await save('members', c1, { email: 'Maria@Spa.com', name: 'Maria', role: 'owner' }); await save('members', c1, { email: 'dana@spa.com', name: 'Dana', role: 'staff' }); await save('members', c2, { email: 'j@arch.com', name: 'James', role: 'owner' });
  ap1 = await save('approvals', c1, { title: 'Homepage' }); ap2 = await save('approvals', c2, { title: 'Plans' });
  m1 = await save('meters', c1, { label: 'Previews', unit: 'previews', used: 87, included: 100, offers: 'Add 500 for $199' });
  await save('invoices', c1, { title: 'January', amount: 204900, url: 'https://buy.stripe.com/x' });
});
test('closed until Access is configured', async () => { const r = await worker.fetch(new Request(O + '/api/me'), { ...env, POLICY_AUD: '' }); assert.equal(r.status, 503); });
test('rejects missing, forged, wrong-audience, wrong-issuer and expired tokens', async () => {
  assert.equal((await hit('', '/api/me')).s, 401);
  for (const o of [{ key: other }, { aud: 'x' }, { iss: 'https://evil.cloudflareaccess.com' }, { exp: '-1h' }]) assert.equal((await hit(A, '/api/me', null, {}, o)).s, 401);
  assert.equal((await hit('', '/', null, { 'Cf-Access-Authenticated-User-Email': A })).s, 403);
});
test('unknown people see nothing', async () => { assert.equal((await hit('x@y.com', '/api/me')).s, 403); assert.equal((await hit('x@y.com', '/')).s, 403); });
test('a client only ever sees itself, even when asking for another id', async () => { const r = await hit('j@arch.com', '/api/client?id=' + c1); assert.equal(r.d.client.name, 'Arch'); assert.equal((await hit('j@arch.com', '/api/me')).d.clients, undefined); });
test('owner sees billing but not private notes', async () => { const r = (await hit('maria@spa.com', '/api/client')).d; assert.equal(r.invoices.length, 1); assert.equal(r.client.note, undefined); assert.equal(r.log, undefined); });
test('staff see no billing, prices, people or offers', async () => { const r = (await hit('dana@spa.com', '/api/client')).d; for (const k of ['invoices', 'members', 'requests', 'log']) assert.equal(r[k], undefined); assert.equal(r.client.fee, undefined); assert.equal(r.meters[0].offers, ''); });
test('only the right owner can approve, once', async () => {
  assert.equal((await hit('dana@spa.com', '/api/decide', { id: ap1, state: 'ok' })).s, 403);
  assert.equal((await hit('maria@spa.com', '/api/decide', { id: ap2, state: 'ok' })).s, 409);
  assert.equal((await hit('maria@spa.com', '/api/decide', { id: ap1, state: 'change' })).s, 400);
  assert.equal((await hit('maria@spa.com', '/api/decide', { id: ap1, state: 'ok' })).s, 200);
  assert.equal((await hit('maria@spa.com', '/api/decide', { id: ap1, state: 'ok' })).s, 409);
});
test('clients cannot use DMM tools', async () => { assert.equal((await hit('maria@spa.com', '/api/save', { table: 'clients', id: c1, data: { fee: 1 } })).s, 403); assert.equal((await hit('maria@spa.com', '/api/delete', { table: 'invoices', client: c1, id: 'x' })).s, 403); });
test('limit request is recorded once, using the saved offer', async () => { assert.equal((await hit('maria@spa.com', '/api/ask', { meter: m1, offer: 0 })).s, 200); assert.equal((await hit('maria@spa.com', '/api/ask', { meter: m1, offer: 0 })).s, 409); assert.equal((await hit('j@arch.com', '/api/ask', { meter: m1, offer: 0 })).s, 409); assert.equal((await hit(A, '/api/me')).d.clients.find((c) => c.id === c1).requests, 1); });
test('other sites cannot post', async () => { assert.equal((await hit(A, '/api/save', { table: 'clients', data: { name: 'X' } }, { Origin: 'https://evil.com' })).s, 403); });
test('bad links, tables and shared emails are refused', async () => {
  assert.equal((await hit(A, '/api/save', { table: 'files', client: c1, data: { title: 'x', url: 'javascript:alert(1)' } })).s, 400);
  for (const table of ['log', 'constructor', 'clients; DROP TABLE log']) assert.equal((await hit(A, '/api/save', { table, client: c1, data: { name: 'x' } })).s, 400);
  assert.equal((await hit(A, '/api/save', { table: 'members', client: c2, data: { email: 'maria@spa.com', name: 'M', role: 'owner' } })).s, 409);
});
test('turning a client off closes the door', async () => { await save('clients', '', { active: 0 }, c2); assert.equal((await hit('j@arch.com', '/api/me')).s, 403); });
test('pages carry security headers', async () => { const r = await hit(A, '/'); assert.match(r.h.get('Content-Security-Policy'), /frame-ancestors 'none'/); assert.equal(r.h.get('Cache-Control'), 'no-store'); });
test('logos must be small pictures and colors must be hex', async () => {
  const ok = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal((await hit(A, '/api/save', { table: 'clients', id: c1, data: { logo: ok, color: '#0F766E' } })).s, 200);
  const r = (await hit('maria@spa.com', '/api/client')).d.client; assert.equal(r.logo, ok); assert.equal(r.color, '#0f766e');
  for (const logo of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://x.com/a.png', 'data:image/png;base64,"onerror=', 'data:image/png;base64,' + 'A'.repeat(210000)]) assert.equal((await hit(A, '/api/save', { table: 'clients', id: c1, data: { logo } })).s, 400);
  assert.equal((await hit(A, '/api/save', { table: 'clients', id: c1, data: { color: 'red;}' } })).s, 400);
});
test('project managers see every active project, without money, notes, requests or people', async () => {
  const t = await save('team', '', { email: 'pat@dmmkt.tech', name: 'Pat', active: 1 }), P = 'pat@dmmkt.tech';
  const list = (await hit(P, '/api/me')).d; assert.equal(list.role, 'pm'); assert.equal(list.team, undefined); assert.deepEqual(list.clients.map((c) => c.id), [c1]); assert.equal(list.clients[0].requests, undefined);
  const r = (await hit(P, '/api/client?id=' + c1)).d; assert.equal(r.client.name, 'Spa'); for (const k of ['invoices', 'members', 'requests', 'log']) assert.equal(r[k], undefined); assert.equal(r.client.fee, undefined); assert.equal(r.client.note, undefined); assert.equal(r.meters[0].offers, ''); assert.ok(!JSON.stringify(r).includes('$'));
  assert.equal((await hit(P, '/api/client?id=' + c2)).s, 404);
  const go = (table, data, id, client = c1, path = 'save') => hit(P, '/api/' + path, { table, client, data, id }).then((x) => x.s);
  assert.equal(await go('clients', { stage: 2 }, c1), 200); assert.equal(await go('approvals', { title: 'Logo' }), 200); assert.equal(await go('files', { title: 'Brief', url: 'https://x.com/a' }), 200);
  assert.equal(await go('clients', { stage: 2, fee: 1 }, c1), 403); assert.equal(await go('clients', { stage: 1 }), 403); assert.equal(await go('clients', { stage: 1 }, c2), 404); assert.equal(await go('approvals', { title: 'x' }, undefined, c2), 404);
  assert.equal(await go('approvals', { state: 'ok' }, ap1), 403); for (const x of ['invoices', 'members', 'team', 'meters', 'requests', 'constructor']) assert.equal(await go(x, { title: 'x' }), 403);
  assert.equal(await go('files', {}, 'x', c1, 'delete'), 403); assert.equal((await hit(P, '/api/decide', { id: ap1, state: 'ok' })).s, 403);
  assert.equal((await hit(A, '/api/save', { table: 'team', data: { email: 'maria@spa.com', name: 'M' } })).s, 409); assert.equal((await hit(A, '/api/save', { table: 'members', client: c1, data: { email: P, name: 'P', role: 'staff' } })).s, 409);
  assert.equal((await hit('maria@spa.com', '/api/save', { table: 'team', data: { email: 'z@z.com', name: 'Z' } })).s, 403);
  await save('team', '', { active: 0 }, t); assert.equal((await hit(P, '/api/me')).s, 403);
});
test('work: private tasks stay with the admin, clients only read, project managers update', async () => {
  const w = await save('work', c1, { title: 'Draft pages', project: 'Website', due: '2027-01-05' }), s = await save('work', c1, { title: 'Attorney', private: 1 });
  await save('team', '', { email: 'lee@dmmkt.tech', name: 'Lee', active: 1 }); const P = 'lee@dmmkt.tech';
  for (const who of [P, 'maria@spa.com', 'dana@spa.com']) assert.deepEqual((await hit(who, '/api/client?id=' + c1)).d.work.map((x) => x.id), [w]);
  assert.equal((await hit(A, '/api/client?id=' + c1)).d.work.length, 2); assert.equal((await hit(P, '/api/me')).d.clients[0].tasks, 1);
  const go = (who, id, data) => hit(who, '/api/save', { table: 'work', client: c1, id, data }).then((r) => r.s);
  assert.equal(await go(P, w, { state: 'done' }), 200); assert.equal(await go(P, s, { state: 'done' }), 404); assert.equal(await go(P, w, { private: 1 }), 403);
  assert.equal(await go('maria@spa.com', w, { state: 'todo' }), 403); assert.equal(await go(A, w, { due: 'soon' }), 400);
});
