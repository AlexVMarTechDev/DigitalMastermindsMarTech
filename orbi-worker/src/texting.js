// A dated record of who agreed to get texts, where, and the exact words they saw or heard.
// Nobody is texted unless they are here. Changing the words? Change them on the form too, and raise the version.
export const WORDS = {
  form: { v: 'form-2026-12-31', text: 'Text me about my inquiry and appointments. I agree to receive text messages from Digital Masterminds at the number above. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Agreeing isn’t required to get an estimate or buy anything.' },
  call: { v: 'call-2026-12-31', text: 'Is it okay if we text you about your inquiry and appointments at this number? Message frequency varies, and message and data rates may apply. You can reply STOP anytime.' },
};
export const e164 = (v) => { const d = String(v ?? '').replace(/\D/g, ''); return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? '+1' + d : /^1[2-9]\d{2}[2-9]\d{6}$/.test(d) ? '+' + d : ''; };
const SQL = "CREATE TABLE IF NOT EXISTS text_consent (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, version TEXT NOT NULL, words TEXT NOT NULL, page TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)";
let ready;
export async function saveConsent(env, { client, phone, email = '', source, page = '', id = crypto.randomUUID() }) {
  const to = e164(phone);
  if (!to || !env.PORTAL_DB) return false;
  await (ready ||= env.PORTAL_DB.prepare(SQL).run().catch((e) => { ready = null; throw e; }));
  await env.PORTAL_DB.prepare('INSERT INTO text_consent (id, client_id, phone, email, source, version, words, page, created) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING').bind(id, client, to, String(email).trim().toLowerCase().slice(0, 160), source, WORDS[source].v, WORDS[source].text, String(page).slice(0, 200), new Date().toISOString()).run();
  return true;
}
