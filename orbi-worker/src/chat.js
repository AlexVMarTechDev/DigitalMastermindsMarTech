// POST /api/orbi/chat: streams Hermi's reply to the browser as server-sent events.
//
// Events (one JSON object per `data:` line):
//   {type:"text", text}            a piece of the reply (may contain [tags])
//   {type:"done", stop}            the reply finished
//   {type:"error", message}        something failed; the widget shows a fallback

import Anthropic from '@anthropic-ai/sdk';
import { loadSystemPrompt } from './knowledge.js';
import { VERTICALS, normalizeTier, normalizeVertical, verticalForPath } from './pricing.js';

export const DEFAULT_MODEL = 'claude-sonnet-5-5';

const FALLBACK_TEXT =
  "I can't help with that one, but I'm glad to talk about growing your business. What kind of business do you run?";

// Short, per-request facts the model should know. Sent as a system message after the
// visitor's latest turn so the cached system prompt above it stays identical.
export function contextNote(ctx = {}) {
  const page = String(ctx.page || '/').replace(/[^a-z0-9/_-]/gi, '').slice(0, 80) || '/';
  const lines = [`Page context: the visitor is on ${page}.`];
  const pageVertical = verticalForPath(page);
  if (pageVertical) lines.push(`That is the ${VERTICALS[pageVertical]} vertical page.`);
  const v = normalizeVertical(ctx.vertical);
  if (v) lines.push(`Vertical identified so far: ${VERTICALS[v]} (${v}).`);
  const t = normalizeTier(ctx.tier);
  if (t) lines.push(`Estimate already given: ${t}.`);
  if (ctx.leadSubmitted) lines.push('The visitor has submitted the contact form with consent. Do not ask for their details again; move to the hand-off.');
  if (ctx.voice) lines.push('Voice is on: your reply will be spoken, so keep it especially short and natural.');
  if (ctx.firstTurn) lines.push('This is the first message of the conversation and the site has not greeted the visitor yet.');
  return lines.join(' ');
}

export function buildRequest(env, system, messages, ctx) {
  return {
    model: env.CLAUDE_MODEL || DEFAULT_MODEL,
    max_tokens: 4000,
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages: [...messages, { role: 'system', content: contextNote(ctx) }],
    output_config: { effort: env.CLAUDE_EFFORT || 'low' },
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
}

const sse = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

export function streamChat({ env, messages, ctx, onFinish, client }) {
  const encoder = new TextEncoder();
  const anthropic = client || new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 1 });

  const body = new ReadableStream({
    async start(controller) {
      const send = (o) => controller.enqueue(encoder.encode(sse(o)));
      let text = '';
      let stop = null;
      let usage = null;
      try {
        const system = await loadSystemPrompt(env);
        const stream = anthropic.beta.messages.stream(buildRequest(env, system, messages, ctx));
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            text += event.delta.text;
            send({ type: 'text', text: event.delta.text });
          }
        }
        const final = await stream.finalMessage();
        stop = final.stop_reason;
        usage = final.usage;
        if (stop === 'refusal' && !text.trim()) {
          text = FALLBACK_TEXT;
          send({ type: 'text', text });
        }
        send({ type: 'done', stop });
      } catch (err) {
        const status = err && err.status;
        console.error('orbi chat error', status, err && err.message);
        send({
          type: 'error',
          code: 'claude_' + (status || (err && err.name) || 'error'),
          message: status === 429 || status === 529
            ? "I'm getting a lot of questions right now. Please try again in a moment, or email info@dmmkt.tech."
            : 'Sorry, I lost my train of thought. Please try again, or email info@dmmkt.tech.',
        });
        stop = 'error';
      } finally {
        controller.close();
        if (onFinish) {
          try { await onFinish({ text, stop, usage }); } catch (e) { console.error('orbi log error', e && e.message); }
        }
      }
    },
  });
  return body;
}
