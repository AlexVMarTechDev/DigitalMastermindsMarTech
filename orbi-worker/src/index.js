// Hermi homepage agent: Cloudflare Worker routed at www.dmmkt.tech/api/orbi/*

import { streamChat } from './chat.js';
import { synthesize, voiceProviders } from './tts.js';
import { canListen, transcribe } from './stt.js';
import { submitLead } from './lead.js';
import { phone, purgeCalls } from './phone.js';
import { e164, saveConsent } from './texting.js';
import { AI_RATES, NICHE, TIERS, VERTICALS, normalizeTier, normalizeVertical } from './pricing.js';
import { allow, clientIp, issueSession, verifySession, verifyTurnstile } from './security.js';
import { BadRequest, cleanLead, cleanMessages } from './validate.js';
import { logEvent, logSession, logTurn, markLead, purgeOld } from './store.js';

const BOOKING_URL = 'https://meetings-na2.hubspot.com/digital-masterminds';
const MAX_BODY = 64 * 1024;
const MAX_AUDIO = 2 * 1024 * 1024; // about 45 seconds of speech, with room to spare
const EVENTS = new Set(['open', 'close', 'expand', 'voice_on', 'voice_off', 'mic_on', 'mic_denied', 'estimate_shown', 'calculator_click', 'book_click', 'call_click', 'lead_form_shown']);

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || 'https://www.dmmkt.tech').split(',').map((s) => s.trim()).filter(Boolean);
}

// Requests must come from the site itself. Browsers always send Origin on POST.
function originOk(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return request.method === 'GET';
  return allowedOrigins(env).includes(origin);
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin || !allowedOrigins(env).includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

async function readJson(request) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > MAX_BODY) throw new BadRequest('Request too large');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new BadRequest('Request too large');
  try { return JSON.parse(text || '{}'); } catch { throw new BadRequest('Invalid JSON'); }
}

// Reads the body in chunks so an oversized upload is dropped without being held in memory.
async function readAudio(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_AUDIO) throw new BadRequest('Recording too long');
  if (!request.body) throw new BadRequest('audio is required');
  const chunks = [];
  let size = 0;
  for await (const c of request.body) {
    size += c.byteLength;
    if (size > MAX_AUDIO) throw new BadRequest('Recording too long');
    chunks.push(c);
  }
  return new Blob(chunks).arrayBuffer();
}

async function requireSession(request, env) {
  return verifySession(env, request.headers.get('Authorization'));
}

const tooMany = () => json({ error: 'Too many requests. Please wait a moment and try again.' }, 429, { 'Retry-After': '30' });

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const ip = clientIp(request);

  if (path.startsWith('/api/orbi/phone/')) return phone(request, env, ctx, json); // called by ElevenLabs, with its own checks

  if (request.method === 'GET' && path === '/api/orbi/config') {
    return json({
      turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
      voice: voiceProviders(env).length > 0,
      listen: canListen(env),
      autoOpenVerticalPages: env.AUTO_OPEN_VERTICAL_PAGES === 'true',
      bookingUrl: env.BOOKING_URL || BOOKING_URL,
      tiers: TIERS,
      niche: NICHE,
      aiRates: AI_RATES,
      verticals: VERTICALS,
    }, 200, { 'Cache-Control': 'public, max-age=300' });
  }

  if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
  if (!originOk(request, env)) return json({ error: 'Forbidden' }, 403);
  if (!(await allow(env.RL_IP, `ip:${ip}`))) return tooMany();

  if (path === '/api/orbi/session') {
    const body = await readJson(request);
    if (!(await verifyTurnstile(env, body.turnstileToken, ip))) return json({ error: 'Verification failed. Please refresh and try again.' }, 403);
    const s = await issueSession(env);
    ctx.waitUntil(logSession(env, {
      sid: s.sid, page: String(body.page || '/').slice(0, 200), ip,
      country: request.cf && request.cf.country, userAgent: request.headers.get('User-Agent'),
    }).catch((e) => console.error('log session', e.message)));
    return json({ token: s.token, expiresIn: s.expiresIn });
  }

  if (path === '/api/orbi/texting') {
    if (!(await allow(env.RL_LEAD, `texting:${ip}`))) return tooMany();
    const b = await readJson(request);
    if (b.agree !== true || !e164(b.phone)) throw new BadRequest('A US mobile number and a yes are required.');
    await saveConsent(env, { client: 'dmm', phone: b.phone, email: b.email || '', source: 'form', page: b.page || '' });
    return json({ ok: true });
  }

  const session = await requireSession(request, env);
  if (!session) return json({ error: 'Session expired', code: 'session' }, 401);

  if (path === '/api/orbi/chat') {
    if (!(await allow(env.RL_CHAT, `chat:${session.sid}`))) return tooMany();
    const body = await readJson(request);
    const messages = cleanMessages(body.messages);
    const context = body.context && typeof body.context === 'object' ? body.context : {};
    context.firstTurn = messages.length === 1;
    const userText = messages[messages.length - 1].content;

    let finished;
    ctx.waitUntil(new Promise((r) => { finished = r; }));
    const stream = streamChat({
      env, messages, ctx: context,
      onFinish: async ({ text, stop, usage }) => {
        try {
          await logTurn(env, {
            sid: session.sid, page: context.page, userText, assistantText: text, stop, usage,
            vertical: normalizeVertical((text.match(/\[vertical:([a-z-]+)\]/) || [])[1] || context.vertical),
            tier: normalizeTier((text.match(/\[estimate:([a-z]+)\]/) || [])[1] || context.tier),
          });
        } finally { finished(); }
      },
    });
    return new Response(stream, {
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
    });
  }

  if (path === '/api/orbi/tts') {
    if (!(await allow(env.RL_TTS, `tts:${session.sid}`))) return tooMany();
    const body = await readJson(request);
    try {
      return json(await synthesize(env, body.text));
    } catch (e) {
      if (e instanceof BadRequest) throw e;
      console.error('orbi tts', e.message);
      return json({ error: 'Voice is unavailable right now.' }, e.status || 502);
    }
  }

  if (path === '/api/orbi/stt') {
    if (!(await allow(env.RL_STT, `stt:${session.sid}`))) return tooMany();
    const audio = await readAudio(request);
    try {
      return json(await transcribe(env, audio, request.headers.get('Content-Type')));
    } catch (e) {
      if (e instanceof BadRequest) throw e;
      console.error('orbi stt', e.message);
      return json({ error: 'I could not hear that just now.' }, e.status || 502);
    }
  }

  if (path === '/api/orbi/lead') {
    if (!(await allow(env.RL_LEAD, `lead:${session.sid}`))) return tooMany();
    const body = await readJson(request);
    if (body.website) return json({ ok: true }); // honeypot: bots fill hidden fields
    const lead = cleanLead(body);
    try {
      const res = await submitLead(env, {
        lead,
        messages: Array.isArray(body.messages) ? body.messages.slice(-60) : [],
        vertical: body.vertical, tier: body.tier, page: String(body.page || '/').slice(0, 200),
        attribution: body.attribution && typeof body.attribution === 'object' ? body.attribution : null,
        wantsCall: !!body.wantsCall,
      });
      ctx.waitUntil(Promise.all([
        markLead(env, session.sid, res.contactId, res.summary && res.summary.fitScore),
        logEvent(env, session.sid, 'lead_submitted', { vertical: res.vertical, tier: res.tier }),
      ]).catch((e) => console.error('log lead', e.message)));
      const q = new URLSearchParams({ utm_source: 'website', utm_medium: 'orbi', utm_campaign: 'discovery-call', firstname: lead.firstname, lastname: lead.lastname, email: lead.email });
      return json({ ok: true, bookingUrl: `${env.BOOKING_URL || BOOKING_URL}?${q}` });
    } catch (e) {
      console.error('orbi lead', e.message);
      return json({ error: 'We could not save your details just now. Please email info@dmmkt.tech and we will follow up.' }, 502);
    }
  }

  if (path === '/api/orbi/event') {
    const body = await readJson(request);
    if (!EVENTS.has(body.name)) return json({ error: 'Unknown event' }, 400);
    ctx.waitUntil(logEvent(env, session.sid, body.name, body.detail || null).catch(() => {}));
    return json({ ok: true });
  }

  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await route(request, env, ctx);
    } catch (e) {
      if (e instanceof BadRequest) res = json({ error: e.message }, 400);
      else {
        console.error('orbi unhandled', e && e.stack);
        res = json({ error: 'Something went wrong.' }, 500);
      }
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(Promise.allSettled([purgeOld(env), purgeCalls(env)]));
  },
};
