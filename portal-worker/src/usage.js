// What DMM's own API accounts have used this month. Admins only. The keys are Worker secrets and never leave the server.
const get = async (url, headers) => {
  let r; try { r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) }); } catch { throw new Error('Couldn’t reach this service. Try again shortly.'); }
  if (r.status === 401 || r.status === 403) throw new Error('This key was refused. Check that it’s active and has the right permission.');
  if (r.status === 429) throw new Error('This service asked us to slow down. Try again in a few minutes.');
  if (!r.ok) throw new Error(`This service answered with an error (${r.status}).`);
  return r.json();
};
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
const paged = async (url, headers, each) => { let page = '', d; for (let i = 0; i < 12; i++) { d = await get(url + (page ? '&page=' + encodeURIComponent(page) : ''), headers); each(d); if (!d.has_more || !d.next_page) return d; page = d.next_page; } throw new Error('Too much data to add up here.'); };
const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
const split = (m) => [...m].map(([name, cents]) => ({ name, cents: Math.round(cents) })).filter((x) => x.cents > 0).sort((a, b) => b.cents - a.cents).slice(0, 8);

export const SERVICES = [
  { id: 'elevenlabs', name: 'ElevenLabs', secret: 'ELEVENLABS_API_KEY', url: 'https://elevenlabs.io/app/usage', async read(key) {
    const d = await get('https://api.elevenlabs.io/v1/user/subscription', { 'xi-api-key': key });
    return { plan: String(d.tier || ''), unit: 'credits', used: Number(d.character_count) || 0, limit: Number(d.character_limit) || 0, resets: d.next_character_count_reset_unix ? new Date(d.next_character_count_reset_unix * 1000).toISOString() : '' };
  } },
  { id: 'anthropic', name: 'Anthropic API', secret: 'ANTHROPIC_ADMIN_KEY', url: 'https://platform.claude.com/spending/cost', async read(key) {
    // Amounts are decimal strings in cents, after discounts and before credits.
    const m = new Map(); let cents = 0;
    const last = await paged(`https://api.anthropic.com/v1/organizations/analytics/cost?starting_at=${monthStart().toISOString()}&group_by[]=model&limit=1000`, { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'analytics-usage-cost-2026-08-24' }, (d) => d.data.forEach((r) => { const c = Number(r.cost.amount) || 0; cents += c; add(m, r.group?.model || 'Other', c); }));
    return { cents: Math.round(cents), parts: split(m), asOf: last.data_refreshed_at || '' };
  } },
  { id: 'openai', name: 'OpenAI API', secret: 'OPENAI_ADMIN_KEY', url: 'https://platform.openai.com/usage', async read(key) {
    const m = new Map(); let cents = 0;
    await paged(`https://api.openai.com/v1/organization/costs?start_time=${monthStart() / 1000}&limit=31&group_by=line_item`, { Authorization: 'Bearer ' + key }, (d) => d.data.forEach((b) => (b.results || b.result || []).forEach((r) => { const c = (Number(r.amount?.value) || 0) * 100; cents += c; add(m, r.line_item || 'Other', c); })));
    return { cents: Math.round(cents), parts: split(m) };
  } },
];

// Answers are kept for ten minutes so opening the page doesn't call the services every time.
export async function apiUsage(env, fresh) {
  return Promise.all(SERVICES.map(async (s) => {
    const base = { id: s.id, name: s.name, url: s.url };
    if (!env[s.secret]) return { ...base, off: true };
    const old = await env.DB.prepare('SELECT value, at FROM cache WHERE id = ?').bind(s.id).first();
    if (old && Date.now() - old.at < (fresh ? 6e4 : 6e5)) return { ...base, ...JSON.parse(old.value), at: old.at };
    try {
      const v = await s.read(env[s.secret].trim()), at = Date.now();
      await env.DB.prepare('INSERT INTO cache (id, value, at) VALUES (?,?,?) ON CONFLICT (id) DO UPDATE SET value = excluded.value, at = excluded.at').bind(s.id, JSON.stringify(v), at).run();
      return { ...base, ...v, at };
    } catch (e) { return { ...base, ...(old ? { ...JSON.parse(old.value), at: old.at } : {}), error: e instanceof TypeError ? 'This service sent an answer we couldn’t read.' : e.message }; }
  }));
}
