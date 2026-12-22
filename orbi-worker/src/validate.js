// Input validation for requests coming from the browser.

export const LIMITS = {
  maxMessages: 40,
  maxMessageChars: 1500,
  maxTotalChars: 24000,
  maxTtsChars: 600,
};

export class BadRequest extends Error {}

// Accepts [{role:'user'|'assistant', content:string}], returns a cleaned copy that
// alternates roles, starts and ends with a user turn, and fits the limits.
export function cleanMessages(input) {
  if (!Array.isArray(input) || input.length === 0) throw new BadRequest('messages must be a non-empty array');
  let msgs = input
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, LIMITS.maxMessageChars).trim() }))
    .filter((m) => m.content.length > 0);

  // Merge consecutive turns from the same role.
  const merged = [];
  for (const m of msgs) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content += '\n\n' + m.content;
    else merged.push({ ...m });
  }
  msgs = merged;

  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new BadRequest('last message must be from the user');
  // The widget greets locally, so a conversation can open with Hermi's line. The API
  // needs a user turn first; record that the visitor opened the chat.
  if (msgs[0].role !== 'user') msgs.unshift({ role: 'user', content: OPENED });

  // Keep the most recent turns within the limits.
  while (msgs.length > LIMITS.maxMessages) msgs.splice(0, 2);
  let total = msgs.reduce((n, m) => n + m.content.length, 0);
  while (total > LIMITS.maxTotalChars && msgs.length > 1) {
    total -= msgs[0].content.length + (msgs[1]?.content.length || 0);
    msgs.splice(0, 2);
  }
  return msgs;
}

export const OPENED = '(The visitor opened the Hermi chat on the website.)';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function cleanLead(body) {
  const s = (v, n = 120) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const lead = {
    firstname: s(body.firstname, 80),
    lastname: s(body.lastname, 80),
    email: s(body.email, 160).toLowerCase(),
    company: s(body.company, 160),
  };
  if (!lead.firstname) throw new BadRequest('First name is required.');
  if (!EMAIL.test(lead.email)) throw new BadRequest('Please enter a valid email address.');
  if (!lead.company) throw new BadRequest('Company name is required.');
  if (body.consent !== true) throw new BadRequest('Consent is required before we save your details.');
  return lead;
}

// Remove anything that looks like a phone number. Hermi must never show or say one.
const PHONE = /(\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
export function stripPhones(text) {
  return String(text).replace(PHONE, 'the Call us button');
}
