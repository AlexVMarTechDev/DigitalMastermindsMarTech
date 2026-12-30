// Cloudflare Access signs every request it lets through. We check that signature ourselves,
// so nothing is served if Access is ever switched off or bypassed.
import { createRemoteJWKSet, jwtVerify } from 'jose';

const sets = new Map();

export const configured = (env) => /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.TEAM_DOMAIN || '') && !!env.POLICY_AUD;

export async function signedInEmail(request, env) {
  if (!configured(env)) return null;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  if (!sets.has(env.TEAM_DOMAIN)) sets.set(env.TEAM_DOMAIN, createRemoteJWKSet(new URL(`${env.TEAM_DOMAIN}/cdn-cgi/access/certs`)));
  try {
    const { payload } = await jwtVerify(token, sets.get(env.TEAM_DOMAIN), {
      issuer: env.TEAM_DOMAIN, audience: env.POLICY_AUD, algorithms: ['RS256'],
    });
    return typeof payload.email === 'string' && payload.email ? payload.email.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

export const isAdmin = (email, env) => String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean).includes(email);
