// Tier pricing used by Hermi for pre-scope estimates.
//
// Every number matches the customer calculator (customer-calculator.html, TIERS and IND):
// the low end of each range is AI agents only, the high end is digital marketing plus
// AI agents together, and industries with more complex setups carry the calculator's
// multiplier. These are starting price points; each client's plan is tailored after the
// diagnosis. When prices change, update both files.
//
// The browser widget reads these through GET /api/orbi/config, so this file is the
// single source for the numbers Hermi shows in its estimate card.

export const TIERS = {
  foundation: {
    id: 'foundation',
    name: 'Foundation',
    tagline: 'Establish a presence',
    ai: { setup: 1500, monthly: 875 },
    dm: { setup: 2500, monthly: 1500 },
    conversations: 400,
    diagnosis: 'A focused look at how potential clients reach you today',
    includes: [
      'Lead Response Agent',
      'Scheduling & Reminder Agent',
      'Monthly performance summary',
    ],
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    tagline: 'Be visible',
    ai: { setup: 3000, monthly: 1800 },
    dm: { setup: 3500, monthly: 2500 },
    conversations: 1200,
    diagnosis: 'Adds where potential clients drop off and how nearby competitors compare',
    includes: [
      'Everything in Foundation',
      'Industry intake and qualification agents',
      'Nurture and follow-up for leads and past customers',
      'Review and reputation agent',
      'Competitor benchmarking and weekly reporting',
    ],
  },
  full: {
    id: 'full',
    name: 'Full Journey',
    tagline: 'Goal-based performance',
    // Includes the live video avatar: $3,500 + $800 a month (about $320 delivery cost for 500 avatar minutes, 60% margin).
    ai: { setup: 5000, monthly: 4300 },
    dm: { setup: 5000, monthly: 4000 },
    conversations: 3000,
    diagnosis: 'A complete review of all five stages, from awareness to loyalty',
    includes: [
      'Everything in Growth',
      'AI voice agent for calls and after-hours inquiries',
      'Content and creative agents, AI video avatar',
      'Paid search support and market analysis',
      'Client dashboard, live reporting and ongoing tuning',
    ],
  },
};

// Base ranges: [AI agents only, digital marketing + AI agents].
for (const t of Object.values(TIERS)) {
  t.monthly = [t.ai.monthly, t.ai.monthly + t.dm.monthly];
  t.setup = [t.ai.setup, t.ai.setup + t.dm.setup];
}

export const TIER_IDS = Object.keys(TIERS);

// Industry multipliers from the calculator (IND[...].niche). Unlisted industries are 1.0.
export const NICHE = { 'health-wellness': 0.95, 'law-firms': 1.1, franchises: 1.2 };

// Industries with their own AI-agent prices (the calculator's IND[...].ai). These replace TIERS[...].ai.
// Real estate Full Journey leaves out AI voice and the video avatar, which are add-ons there.
export const AI_RATES = {
  'real-estate': {
    foundation: { setup: 1600, monthly: 875 },
    growth: { setup: 3000, monthly: 1800 },
    full: {
      setup: 5000,
      monthly: 3500,
      includes: [
        'Everything in Growth',
        'Content and creative agents',
        'Paid search support and market analysis',
        'Client dashboard, live reporting and ongoing tuning',
      ],
    },
  },
};

// Real estate add-ons (the calculator's ADDON). `minutes` are included each month.
export const ADD_ONS = {
  voice: {
    foundation: { setup: 900, monthly: 225, minutes: 240 },
    growth: { setup: 1200, monthly: 450, minutes: 720 },
    full: { setup: 1800, monthly: 825, minutes: 1800 },
  },
  avatar: { full: { setup: 2400, monthly: 1150, minutes: 500 } },
};

// Each AI voice call minute above the included minutes.
export const EXTRA_CALL_MINUTE = 0.3;

const addOnText = (byTier) => Object.entries(byTier)
  .map(([id, a]) => `${TIERS[id].name} $${a.monthly.toLocaleString('en-US')} per month plus $${a.setup.toLocaleString('en-US')} setup, up to ${a.minutes.toLocaleString('en-US')} minutes a month`)
  .join('; ');

// Ranges for one tier, adjusted for the visitor's industry when known.
export function rangesFor(tierId, vertical) {
  const t = TIERS[tierId];
  const f = NICHE[vertical] || 1;
  const ai = AI_RATES[vertical]?.[tierId] || t.ai;
  const range = (k) => [ai[k], ai[k] + t.dm[k]].map((n) => Math.round(n * f));
  return { monthly: range('monthly'), setup: range('setup'), factor: f };
}

// HubSpot `dmm_vertical` enumeration values (checked against the portal).
export const VERTICALS = {
  'med-spas': 'MedSpas',
  'health-wellness': 'Health & Wellness',
  'real-estate': 'Real Estate',
  architects: 'Architects & Interior Designers',
  construction: 'Construction & Home Services',
  franchises: 'Franchises & Multi-Locations',
  cpas: 'CPAs',
  'law-firms': 'Law Firms',
  other: 'Other',
};

// Site page slug -> vertical, so Hermi knows which vertical page the visitor is on.
export const PAGE_VERTICAL = {
  'med-spas': 'med-spas',
  'health-wellness': 'health-wellness',
  'real-estate': 'real-estate',
  architects: 'architects',
  'construction-home-services': 'construction',
  'franchises-multi-locations': 'franchises',
  cpas: 'cpas',
  'law-firms': 'law-firms',
  'other-businesses': 'other',
};

export function verticalForPath(path) {
  const slug = String(path || '').replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
  return PAGE_VERTICAL[slug] || null;
}

export function normalizeTier(t) {
  const v = String(t || '').toLowerCase().replace(/[^a-z]/g, '');
  if (v === 'foundation') return 'foundation';
  if (v === 'growth') return 'growth';
  if (v === 'full' || v === 'fulljourney') return 'full';
  return null;
}

export function normalizeVertical(v) {
  const s = String(v || '').toLowerCase().trim();
  if (VERTICALS[s]) return s;
  return PAGE_VERTICAL[s] || null;
}

const usd = (n) => '$' + n.toLocaleString('en-US');

export function formatRange([lo, hi]) {
  return `${usd(lo)}–${usd(hi)}`;
}

// Plain-text price table for the system prompt.
export function pricingTable() {
  return TIER_IDS.map((id) => {
    const t = TIERS[id];
    return `- ${t.name} (tag id "${id}"): starting at ${formatRange(t.monthly)} per month (AI agents only at the low end, AI agents plus digital marketing at the high end), plus a one-time setup fee of ${formatRange(t.setup)}. Up to ${t.conversations.toLocaleString('en-US')} agent conversations a month. Diagnosis depth: ${t.diagnosis}. Includes: ${t.includes.join('; ')}.`;
  }).join('\n') + `\nIndustry adjustments (applied to every figure above, as in the calculator): Health & Wellness x0.95, Law Firms x1.1, Franchises & Multi-Locations x1.2, all other industries x1.0. Example: Growth for a franchise starts at ${formatRange(rangesFor('growth', 'franchises').monthly)} per month.\nReal Estate & Property Management has its own Foundation price: starting at ${formatRange(rangesFor('foundation', 'real-estate').monthly)} per month plus a one-time setup fee of ${formatRange(rangesFor('foundation', 'real-estate').setup)}. Its Growth and Full Journey prices match the table, but for this industry the AI voice agent and the AI video avatar are not included in Full Journey: both are add-ons on top of the package price. AI voice agent add-on: ${addOnText(ADD_ONS.voice)}. Each extra call minute is $${EXTRA_CALL_MINUTE.toFixed(2)}. AI video avatar add-on: ${addOnText(ADD_ONS.avatar)} (only with Full Journey). Virtual staging with a video tour is separate, at $225 per unit.`;
}
