// POST /api/orbi/tts: turns one sentence of Orbi's reply into speech with ElevenLabs,
// returning the audio plus per-character timing for lip-sync.
// The ElevenLabs key stays in the Worker; the browser only sees audio and timings.

import { stripPhones, LIMITS, BadRequest } from './validate.js';

const API = 'https://api.elevenlabs.io/v1/text-to-speech';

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

export async function synthesize(env, rawText, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  if (!env.ELEVENLABS_API_KEY || !env.ELEVENLABS_VOICE_ID) {
    const e = new Error('Voice is not configured');
    e.status = 503;
    throw e;
  }
  const text = cleanSpeechText(rawText);
  const model = env.ELEVENLABS_MODEL || 'eleven_flash_v2_5';
  const key = await sha256(`${env.ELEVENLABS_VOICE_ID}|${model}|${text}`);
  const cacheReq = new Request(`https://orbi-tts-cache.internal/${key}`);

  if (cache) {
    const hit = await cache.match(cacheReq);
    if (hit) return hit.json();
  }

  const r = await fetchImpl(`${API}/${encodeURIComponent(env.ELEVENLABS_VOICE_ID)}/with-timestamps?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: model,
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
    }),
  });
  if (!r.ok) {
    const e = new Error(`ElevenLabs ${r.status}`);
    e.status = r.status === 429 ? 429 : 502;
    throw e;
  }
  const j = await r.json();
  const a = j.alignment || j.normalized_alignment || {};
  const out = {
    audio: j.audio_base64,
    format: 'mp3',
    alignment: {
      chars: a.characters || [],
      starts: a.character_start_times_seconds || [],
      ends: a.character_end_times_seconds || [],
    },
  };
  if (cache) {
    await cache.put(cacheReq, new Response(JSON.stringify(out), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=604800' },
    }));
  }
  return out;
}
