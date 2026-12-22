// POST /api/orbi/tts: turns one sentence of Hermi's reply into speech, returning the
// audio plus per-character timing for lip-sync. Voice keys stay in the Worker; the
// browser only sees audio and timings.

import { stripPhones, LIMITS, BadRequest } from './validate.js';

async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function cleanSpeechText(text) {
  const t = stripPhones(String(text || ''))
    .replace(/\[[a-z-]+(?::[a-z0-9-]+)?\]/gi, '') // gesture tags never reach the voice
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) throw new BadRequest('text is required');
  return t.slice(0, LIMITS.maxTtsChars);
}

// Voice providers, tried in order. Both speak ElevenLabs' API, so one client serves both:
//   1. VoiceStudio (self-hosted, ElevenLabs-compatible), when VOICESTUDIO_URL is set.
//   2. ElevenLabs, when ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID are set.
// If the first fails (server down, timeout), Hermi falls back to the next.
export function voiceProviders(env) {
  const list = [];
  if (env.VOICESTUDIO_URL && env.VOICESTUDIO_VOICE_ID) {
    list.push({
      name: 'voicestudio',
      base: env.VOICESTUDIO_URL.replace(/\/+$/, ''),
      key: env.VOICESTUDIO_API_KEY || '',
      voice: env.VOICESTUDIO_VOICE_ID,
      model: env.VOICESTUDIO_MODEL || 'eleven_flash_v2_5',
      timeoutMs: Number(env.VOICESTUDIO_TIMEOUT_MS || 8000),
    });
  }
  if (env.ELEVENLABS_API_KEY && env.ELEVENLABS_VOICE_ID) {
    list.push({
      name: 'elevenlabs',
      base: 'https://api.elevenlabs.io',
      key: env.ELEVENLABS_API_KEY,
      voice: env.ELEVENLABS_VOICE_ID,
      model: env.ELEVENLABS_MODEL || 'eleven_flash_v2_5',
      timeoutMs: 10000,
    });
  }
  return list;
}

async function callProvider(p, text, fetchImpl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), p.timeoutMs);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (p.key) headers['xi-api-key'] = p.key;
    const r = await fetchImpl(`${p.base}/v1/text-to-speech/${encodeURIComponent(p.voice)}/with-timestamps?output_format=mp3_44100_64`, {
      method: 'POST',
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        text,
        model_id: p.model,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
      }),
    });
    if (!r.ok) {
      const e = new Error(`${p.name} ${r.status}`);
      e.status = r.status === 429 ? 429 : 502;
      throw e;
    }
    const j = await r.json();
    if (!j.audio_base64) throw Object.assign(new Error(`${p.name} returned no audio`), { status: 502 });
    const a = j.alignment || j.normalized_alignment || {};
    return {
      audio: j.audio_base64,
      format: 'mp3',
      provider: p.name,
      alignment: {
        chars: a.characters || [],
        starts: a.character_start_times_seconds || [],
        ends: a.character_end_times_seconds || [],
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function synthesize(env, rawText, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  const providers = voiceProviders(env);
  if (!providers.length) {
    const e = new Error('Voice is not configured');
    e.status = 503;
    throw e;
  }
  const text = cleanSpeechText(rawText);
  let lastErr;
  for (const p of providers) {
    const key = await sha256(`${p.name}|${p.voice}|${p.model}|${text}`);
    const cacheReq = new Request(`https://orbi-tts-cache.internal/${key}`);
    if (cache) {
      const hit = await cache.match(cacheReq);
      if (hit) return hit.json();
    }
    try {
      const out = await callProvider(p, text, fetchImpl);
      if (cache) {
        await cache.put(cacheReq, new Response(JSON.stringify(out), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=604800' },
        }));
      }
      return out;
    } catch (e) {
      lastErr = e;
      console.warn(`orbi voice: ${p.name} failed (${e.message})${providers.length > 1 ? ', trying the next provider' : ''}`);
    }
  }
  throw lastErr;
}
