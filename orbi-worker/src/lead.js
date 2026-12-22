// POST /api/orbi/lead: the visitor submitted Hermi's contact form with consent.
// Summarize the conversation, then send contact + note to HubSpot.

import Anthropic from '@anthropic-ai/sdk';
import { HubSpot } from './hubspot.js';
import { TIERS, VERTICALS, formatRange, normalizeTier, normalizeVertical, rangesFor } from './pricing.js';
import { DEFAULT_MODEL } from './chat.js';
import { stripPhones } from './validate.js';

const SUMMARY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'painPoints', 'currentTools', 'teamSize', 'recommended', 'fitScore', 'fitReason', 'nextStep'],
  properties: {
    summary: { type: 'string', description: 'Two or three sentences for the DMM team: who this is and what they want.' },
    painPoints: { type: 'array', items: { type: 'string' }, description: 'Where they are losing ground, in their words where possible.' },
    currentTools: { type: 'string', description: 'CRM, booking, phone and messaging tools mentioned, or "not discussed".' },
    teamSize: { type: 'string', description: 'Team size or number of locations, or "not discussed".' },
    recommended: { type: 'array', items: { type: 'string' }, description: 'Agents and services Hermi recommended.' },
    fitScore: { type: 'integer', description: '1 (poor fit) to 5 (strong fit) for DMM, based on the good-fit criteria.' },
    fitReason: { type: 'string', description: 'One sentence explaining the score.' },
    nextStep: { type: 'string', description: 'Suggested next step for the DMM team.' },
  },
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function transcriptText(messages) {
  return (messages || [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => `${m.role === 'user' ? 'Visitor' : 'Hermi'}: ${stripPhones(m.content).slice(0, 1500)}`)
    .join('\n')
    .slice(-20000);
}

export async function summarize(env, transcript, client) {
  if (!transcript.trim()) return null;
  const anthropic = client || new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 1 });
  const res = await anthropic.beta.messages.create({
    model: env.CLAUDE_MODEL || DEFAULT_MODEL,
    max_tokens: 2000,
    system: 'You write CRM notes for Digital Masterminds, a digital marketing and AI agent agency for service businesses. Summarize the website chat between a visitor and Hermi, the site assistant, for the sales team. Be factual; do not invent details that were not said.',
    messages: [{ role: 'user', content: `<transcript>\n${transcript}\n</transcript>` }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SUMMARY_SCHEMA } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') return null;
  const block = res.content.find((b) => b.type === 'text');
  return block ? JSON.parse(block.text) : null;
}

export function noteHtml({ lead, vertical, tier, summary, transcript, page, attribution, wantsCall }) {
  const t = tier ? TIERS[tier] : null;
  const rows = [
    ['Source', 'Hermi website assistant'],
    ['Page', page || '/'],
    ['Vertical', vertical ? `${VERTICALS[vertical]} (${vertical})` : 'not identified'],
    ['Estimated tier', t ? `${t.name}: starting at ${formatRange(rangesFor(tier, vertical).monthly)}/mo + ${formatRange(rangesFor(tier, vertical).setup)} setup (pre-scope, before diagnosis)` : 'not estimated'],
    ['Wants a call', wantsCall ? 'yes' : 'not stated'],
  ];
  if (summary) {
    rows.push(['Fit score', `${summary.fitScore}/5: ${summary.fitReason}`]);
    rows.push(['Team size / locations', summary.teamSize]);
    rows.push(['Current tools', summary.currentTools]);
  }
  const attr = attribution && attribution.p ? Object.entries(attribution.p).map(([k, v]) => `${k}=${v}`).join(', ') : '';
  if (attr) rows.push(['Attribution', attr]);

  let html = `<p><strong>Hermi lead: ${esc(lead.firstname)} ${esc(lead.lastname)}, ${esc(lead.company)}</strong></p>`;
  html += `<p>Tags: #orbi #vertical-${esc(vertical || 'unknown')} #tier-${esc(tier || 'none')}</p>`;
  html += '<ul>' + rows.map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${esc(v)}</li>`).join('') + '</ul>';
  if (summary) {
    html += `<p><strong>Summary:</strong> ${esc(summary.summary)}</p>`;
    if (summary.painPoints?.length) html += `<p><strong>Where they're losing ground:</strong></p><ul>${summary.painPoints.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`;
    if (summary.recommended?.length) html += `<p><strong>Hermi recommended:</strong> ${esc(summary.recommended.join('; '))}</p>`;
    html += `<p><strong>Next step:</strong> ${esc(summary.nextStep)}</p>`;
  }
  html += '<p><strong>Before the call:</strong> send the tech-stack intake (CRM, booking, phone and messaging tools).</p>';
  html += `<p><strong>Transcript</strong></p><pre>${esc(transcript)}</pre>`;
  return html;
}

export async function submitLead(env, { lead, messages, vertical, tier, page, attribution, wantsCall }, deps = {}) {
  if (!env.HUBSPOT_TOKEN) {
    const e = new Error('HubSpot is not configured');
    e.status = 503;
    throw e;
  }
  const v = normalizeVertical(vertical);
  const t = normalizeTier(tier);
  const transcript = transcriptText(messages);

  let summary = null;
  try {
    summary = await summarize(env, transcript, deps.anthropic);
  } catch (e) {
    console.error('orbi summary failed', e && e.message); // the lead still goes through
  }

  const hs = new HubSpot(env.HUBSPOT_TOKEN, deps.fetch || fetch);
  const custom = {};
  if (v) custom.dmm_vertical = v;
  if (t && env.HUBSPOT_TIER_PROPERTY) custom[env.HUBSPOT_TIER_PROPERTY] = t;
  const { id, created } = await hs.upsertContact(lead, custom);
  await hs.addNote(id, noteHtml({ lead, vertical: v, tier: t, summary, transcript, page, attribution, wantsCall }));
  return { contactId: id, created, summary, vertical: v, tier: t };
}
