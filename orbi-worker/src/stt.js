// POST /api/orbi/stt: turns one spoken visitor message into text with ElevenLabs Scribe.
// The audio is passed straight through: this Worker never stores or logs it.

import { BadRequest, LIMITS } from './validate.js';

const TYPES = { 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/ogg': 'ogg' };

export function canListen(env) {
  return !!env.ELEVENLABS_API_KEY;
}

export async function transcribe(env, audio, contentType, { fetchImpl = fetch } = {}) {
  if (!canListen(env)) throw Object.assign(new Error('Listening is not configured'), { status: 503 });
  const type = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (!TYPES[type]) throw new BadRequest('Unsupported audio type');
  if (!audio || !audio.byteLength) throw new BadRequest('audio is required');

  const form = new FormData();
  form.append('model_id', env.ELEVENLABS_STT_MODEL || 'scribe_v2');
  form.append('tag_audio_events', 'false'); // no "(laughter)" in the visitor's message
  form.append('file', new Blob([audio], { type }), `speech.${TYPES[type]}`);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetchImpl('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY }, body: form, signal: ctrl.signal,
    });
    if (!r.ok) throw Object.assign(new Error(`elevenlabs stt ${r.status}`), { status: r.status === 429 ? 429 : 502 });
    const j = await r.json();
    return { text: String(j.text || '').trim().slice(0, LIMITS.maxMessageChars) };
  } finally {
    clearTimeout(timer);
  }
}
