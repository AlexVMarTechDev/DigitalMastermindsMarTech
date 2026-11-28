// Conversation logs and analytics in Cloudflare D1 (binding ORBI_DB). Every function is a
// no-op when the binding isn't configured, so phase 1 runs without a database.
// Retention: transcripts are kept 12 months after the last message (Privacy Policy);
// the scheduled handler in index.js deletes older rows.

export async function logSession(env, { sid, page, ip, country, userAgent }) {
  if (!env.ORBI_DB) return;
  await env.ORBI_DB.prepare(
    `INSERT OR IGNORE INTO sessions (id, created_at, last_at, landing_page, country, user_agent, ip_hash)
     VALUES (?1, datetime('now'), datetime('now'), ?2, ?3, ?4, ?5)`
  ).bind(sid, page || '/', country || null, (userAgent || '').slice(0, 200), ip ? await hashIp(env, ip) : null).run();
}

export async function logTurn(env, { sid, page, userText, assistantText, stop, usage, vertical, tier }) {
  if (!env.ORBI_DB) return;
  const db = env.ORBI_DB;
  await db.batch([
    db.prepare(`INSERT INTO messages (session_id, created_at, role, content, page) VALUES (?1, datetime('now'), 'user', ?2, ?3)`)
      .bind(sid, userText.slice(0, 4000), page || '/'),
    db.prepare(`INSERT INTO messages (session_id, created_at, role, content, page, stop_reason, input_tokens, output_tokens, cache_read_tokens)
                VALUES (?1, datetime('now'), 'assistant', ?2, ?3, ?4, ?5, ?6, ?7)`)
      .bind(sid, assistantText.slice(0, 8000), page || '/', stop || null,
        usage?.input_tokens ?? null, usage?.output_tokens ?? null, usage?.cache_read_input_tokens ?? null),
    db.prepare(`UPDATE sessions SET last_at = datetime('now'), turns = turns + 1,
                vertical = COALESCE(?2, vertical), tier = COALESCE(?3, tier) WHERE id = ?1`)
      .bind(sid, vertical || null, tier || null),
  ]);
}

export async function logEvent(env, sid, name, detail) {
  if (!env.ORBI_DB) return;
  await env.ORBI_DB.prepare(`INSERT INTO events (session_id, created_at, name, detail) VALUES (?1, datetime('now'), ?2, ?3)`)
    .bind(sid, name, detail ? JSON.stringify(detail).slice(0, 2000) : null).run();
}

export async function markLead(env, sid, contactId, fitScore) {
  if (!env.ORBI_DB) return;
  await env.ORBI_DB.prepare(`UPDATE sessions SET lead_contact_id = ?2, fit_score = ?3 WHERE id = ?1`)
    .bind(sid, String(contactId), fitScore ?? null).run();
}

export async function purgeOld(env) {
  if (!env.ORBI_DB) return;
  const db = env.ORBI_DB;
  const old = `SELECT id FROM sessions WHERE last_at < datetime('now', '-12 months')`;
  await db.batch([
    db.prepare(`DELETE FROM messages WHERE session_id IN (${old})`),
    db.prepare(`DELETE FROM events WHERE session_id IN (${old})`),
    db.prepare(`DELETE FROM sessions WHERE last_at < datetime('now', '-12 months')`),
  ]);
}

// IPs are stored only as a salted hash, for abuse analysis.
async function hashIp(env, ip) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.SESSION_SECRET || ''}|${ip}`));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
