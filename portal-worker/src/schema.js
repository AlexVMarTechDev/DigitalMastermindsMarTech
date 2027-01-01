const SQL = [
  `CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT '', fee INTEGER NOT NULL DEFAULT 0, stage INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'staff', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'open', comment TEXT NOT NULL DEFAULT '', decided_by TEXT NOT NULL DEFAULT '', decided_at TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meters (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, label TEXT NOT NULL, unit TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, included INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, offers TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, title TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, due TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'due', url TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, title TEXT NOT NULL, asked_by TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'new', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS log (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS team (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS work (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, title TEXT NOT NULL, project TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'todo', private INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS services (id TEXT PRIMARY KEY, name TEXT NOT NULL, cost INTEGER NOT NULL DEFAULT 0, budget INTEGER NOT NULL DEFAULT 0, url TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cache (id TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS lines (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, agent TEXT NOT NULL UNIQUE, label TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, channel TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', booked TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '[]', secs INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'new', created TEXT NOT NULL)`,
  ...['lines', 'messages', 'work', 'members', 'approvals', 'meters', 'files', 'invoices', 'requests', 'log'].map((t) => `CREATE INDEX IF NOT EXISTS ${t}_client ON ${t} (client_id)`),
];
let ready;
export const ensure = (db) => (ready ||= db.batch(SQL.map((s) => db.prepare(s))).catch((e) => { ready = null; throw e; }));

// What DMM staff may write, and how each field is checked.
const text = (max, need) => (v) => { const s = String(v ?? '').trim(); if (s.length > max || (need && !s)) throw new Error('text'); return s; };
const int = (max) => (v) => { const n = Math.round(Number(v || 0)); if (!Number.isFinite(n) || n < 0 || n > max) throw new Error('number'); return n; };
const oneOf = (...o) => (v) => { if (!o.includes(v)) throw new Error('choice'); return v; };
const link = (need) => (v) => { const s = String(v ?? '').trim(); if (!s && !need) return ''; const u = new URL(s); if (u.protocol !== 'https:' || s.length > 1000) throw new Error('link'); return u.href; };
const email = (v) => { const s = String(v ?? '').trim().toLowerCase(); if (s.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) throw new Error('email'); return s; };
// Logos are small pictures only. SVG is refused because it can carry code.
const logo = (v) => { const s = String(v ?? ''); if (s && (s.length > 200000 || !/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s))) throw new Error('logo'); return s; };
const color = (v) => { const s = String(v ?? '').toLowerCase(); if (s && !/^#[0-9a-f]{6}$/.test(s)) throw new Error('color'); return s; };
const date = (v) => { const s = String(v ?? ''); if (s && !/^\d{4}-\d\d-\d\d$/.test(s)) throw new Error('date'); return s; };
export const TABLES = {
  clients: { name: text(120, 1), plan: text(200), fee: int(1e6), stage: int(4), note: text(1000), logo, color, active: int(1) },
  members: { email, name: text(80, 1), role: oneOf('owner', 'staff') },
  approvals: { title: text(160, 1), detail: text(600), url: link(), state: oneOf('open', 'ok', 'change') },
  meters: { label: text(80, 1), unit: text(40, 1), used: int(1e9), included: int(1e9), extra: int(1e9), offers: text(600) },
  files: { title: text(160, 1), url: link(1) },
  invoices: { title: text(160, 1), amount: int(1e9), due: text(10), status: oneOf('due', 'paid'), url: link() },
  requests: { state: oneOf('new', 'done') },
  work: { title: text(200, 1), project: text(80), owner: text(80), due: date, state: oneOf('todo', 'doing', 'wait', 'done'), private: int(1) },
  services: { name: text(80, 1), cost: int(1e9), budget: int(1e9), url: link() },
  lines: { label: text(80, 1), agent: (v) => { const s = String(v ?? '').trim(); if (!/^[A-Za-z0-9_-]{6,120}$/.test(s)) throw new Error('agent'); return s; } },
  team: { email, name: text(80, 1), active: int(1) },
};
// What a DMM project manager may write: progress, work to approve and files. Only the client's owner or an admin records a decision.
export const PM = { clients: ['stage'], approvals: ['title', 'detail', 'url', 'state'], files: ['title', 'url'], work: ['title', 'project', 'owner', 'due', 'state'] };
