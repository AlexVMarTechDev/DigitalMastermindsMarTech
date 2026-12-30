// DMM's project board: tasks from ClickUp, shown by stage. Admins only. CLICKUP_TOKEN is a Worker secret
// (a ClickUp personal token) and never leaves the server; CLICKUP_SPACE_ID picks the space (default: DMM).
const API = 'https://api.clickup.com/api/v2';
const DEFAULT_SPACE = '1800240000022747';

async function get(path, token) {
  let r;
  try { r = await fetch(API + path, { headers: { Authorization: token }, signal: AbortSignal.timeout(12000) }); } catch { throw new Error('Couldn’t reach ClickUp. Try again shortly.'); }
  if (r.status === 401 || r.status === 403) throw new Error('ClickUp refused the token. Check that it’s active and belongs to your account.');
  if (r.status === 429) throw new Error('ClickUp asked us to slow down. Try again in a minute.');
  if (!r.ok) throw new Error(`ClickUp answered with an error (${r.status}).`);
  return r.json();
}

const ms = (v) => (v ? new Date(Number(v)).toISOString() : '');
const PRIORITY = { urgent: 1, high: 2, normal: 3, low: 4 };
const safeUrl = (u) => (/^https:\/\/app\.clickup\.com\//.test(String(u || '')) ? String(u) : '');
const colorOf = (c) => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? String(c) : '');

// Turns ClickUp's answers into what the board draws. Exported for the tests.
export function shapeBoard(space, folders, folderless, pages) {
  const columns = [], seen = new Map();
  const addStatus = (s) => {
    const name = String(s.status || '').trim(); if (!name) return;
    const k = name.toLowerCase();
    if (seen.has(k)) return;
    const col = { name, color: colorOf(s.color), type: String(s.type || 'custom'), order: Number(s.orderindex) || 0 };
    seen.set(k, col); columns.push(col);
  };
  (space.statuses || []).forEach(addStatus);

  const projects = new Map();
  const addList = (l, folder) => { if (l && l.id && !projects.has(String(l.id))) projects.set(String(l.id), { id: String(l.id), name: String(l.name || ''), folder: String(folder || ''), total: 0, done: 0, overdue: 0, start: '', due: '' }); };
  (folders || []).forEach((f) => (f.lists || []).forEach((l) => addList(l, f.name)));
  (folderless || []).forEach((l) => addList(l, ''));

  const now = Date.now(), tasks = [];
  for (const t of pages.flat()) {
    if (!t || !t.id) continue;
    const st = t.status || {}; addStatus(st);
    const list = t.list || {}; addList(list, t.folder && !t.folder.hidden ? t.folder.name : '');
    const closed = st.type === 'closed' || st.type === 'done' || !!t.date_closed || !!t.date_done;
    const task = {
      id: String(t.id), name: String(t.name || '').slice(0, 300), url: safeUrl(t.url), status: String(st.status || ''), list: String(list.id || ''),
      priority: t.priority && PRIORITY[t.priority.priority] ? t.priority.priority : '', due: ms(t.due_date), start: ms(t.start_date), created: ms(t.date_created),
      closed: closed ? ms(t.date_closed || t.date_done) || ms(t.date_updated) : '', sub: !!t.parent,
      who: (t.assignees || []).slice(0, 4).map((a) => String(a.initials || a.username || '?').slice(0, 3)),
    };
    tasks.push(task);
    const p = projects.get(task.list);
    if (p && !task.sub) {
      p.total++; if (closed) p.done++;
      else if (task.due && Date.parse(task.due) < now) p.overdue++;
      const s = task.start || task.created; if (s && (!p.start || s < p.start)) p.start = s;
      if (task.due && (!p.due || task.due > p.due)) p.due = task.due;
    }
  }
  // Columns run from first stage to last: open first, then ClickUp's order, then closed.
  const rank = (c) => (c.type === 'open' ? 0 : c.type === 'closed' || c.type === 'done' ? 2 : 1);
  columns.sort((a, b) => rank(a) - rank(b) || a.order - b.order);
  return { space: String(space.name || ''), columns: columns.map(({ order, ...c }) => c), projects: [...projects.values()], tasks };
}

async function read(token, spaceId) {
  const space = await get(`/space/${encodeURIComponent(spaceId)}`, token);
  const [f, l, team] = await Promise.all([get(`/space/${encodeURIComponent(spaceId)}/folder?archived=false`, token), get(`/space/${encodeURIComponent(spaceId)}/list?archived=false`, token), get('/team', token)]);
  const teamId = (team.teams || []).map((t) => String(t.id)).find(Boolean);
  if (!teamId) throw new Error('This ClickUp token has no workspace.');
  const pages = [];
  for (let page = 0; page < 10; page++) {
    const d = await get(`/team/${teamId}/task?space_ids[]=${encodeURIComponent(spaceId)}&include_closed=true&subtasks=true&page=${page}`, token);
    pages.push(d.tasks || []);
    if (d.last_page !== false || !(d.tasks || []).length) break;
  }
  return shapeBoard(space, f.folders || [], l.lists || [], pages);
}

// Answers are kept for two minutes so the board opens fast; "Check again" asks ClickUp at once.
export async function board(env, fresh) {
  if (!env.CLICKUP_TOKEN) return { off: true };
  const old = await env.DB.prepare('SELECT value, at FROM cache WHERE id = ?').bind('clickup').first();
  if (old && !fresh && Date.now() - old.at < 12e4) return { ...JSON.parse(old.value), at: old.at };
  try {
    const v = await read(env.CLICKUP_TOKEN.trim(), String(env.CLICKUP_SPACE_ID || DEFAULT_SPACE)), at = Date.now();
    await env.DB.prepare('INSERT INTO cache (id, value, at) VALUES (?,?,?) ON CONFLICT (id) DO UPDATE SET value = excluded.value, at = excluded.at').bind('clickup', JSON.stringify(v), at).run();
    return { ...v, at };
  } catch (e) {
    return { ...(old ? { ...JSON.parse(old.value), at: old.at } : {}), error: e instanceof TypeError || e instanceof SyntaxError ? 'ClickUp sent an answer we couldn’t read.' : e.message };
  }
}
