// Bot protection and rate limiting.
//
// Flow: the widget solves a Cloudflare Turnstile challenge once, posts the token to
// /api/orbi/session, and gets back a short-lived signed session token. Every chat,
// voice and lead request carries that token, and is rate-limited per session and per IP.

const enc = new TextEncoder();
const SESSION_TTL_S = 2 * 60 * 60; // 2 hours

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function issueSession(env, now = Date.now()) {
  if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  const sid = crypto.randomUUID();
  const payload = b64url(enc.encode(JSON.stringify({ sid, exp: Math.floor(now / 1000) + SESSION_TTL_S })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env.SESSION_SECRET), enc.encode(payload)));
  return { sid, token: `${payload}.${b64url(sig)}`, expiresIn: SESSION_TTL_S };
}

export async function verifySession(env, header, now = Date.now()) {
  const token = String(header || '').replace(/^Bearer\s+/i, '');
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !env.SESSION_SECRET) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_SECRET), b64urlDecode(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
    if (!data.sid || !data.exp || data.exp < now / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

// Cloudflare Turnstile server-side check. With no secret configured (local dev),
// the check is skipped; production must set TURNSTILE_SECRET.
export async function verifyTurnstile(env, token, ip, fetchImpl = fetch) {
  if (!env.TURNSTILE_SECRET) return env.ALLOW_NO_TURNSTILE === 'true';
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const r = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const j = await r.json();
    return !!j.success;
  } catch {
    return false;
  }
}

// Uses Workers Rate Limiting bindings when configured (wrangler.toml [[ratelimits]]).
// Returns true when the request may proceed.
export async function allow(binding, key) {
  if (!binding || typeof binding.limit !== 'function') return true;
  try {
    const { success } = await binding.limit({ key });
    return success;
  } catch {
    return true; // never take the widget down because the limiter hiccuped
  }
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
}
