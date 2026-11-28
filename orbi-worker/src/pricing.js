// Tier pricing used by Orbi for pre-scope estimates.
//
// Monthly ranges come from the Orbi build spec (section 6). Setup-fee ranges and
// conversation allowances come from the customer calculator (customer-calculator.html,
// TIERS): the low end is a single service line (AI agents only), the high end is
// digital marketing plus AI agents together. Keep both files in step when prices change.
//
// The browser widget reads these through GET /api/orbi/config, so this file is the
// single source for the numbers Orbi shows in its estimate card.

export const TIERS = {
  foundation: {
    id: 'foundation',
    name: 'Foundation',
    tagline: 'Establish a presence',
    monthly: [800, 2000],
    setup: [1500, 4000],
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
    monthly: [2500, 5000],
    setup: [3000, 6500],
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
    monthly: [6000, 10000],
    setup: [5000, 10000],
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

export const TIER_IDS = Object.keys(TIERS);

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

// Site page slug -> vertical, so Orbi knows which vertical page the visitor is on.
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
    return `- ${t.name} (tag id "${id}"): about ${formatRange(t.monthly)} per month, plus a one-time setup fee of about ${formatRange(t.setup)}. Up to ${t.conversations.toLocaleString('en-US')} agent conversations a month. Diagnosis depth: ${t.diagnosis}. Includes: ${t.includes.join('; ')}.`;
  }).join('\n');
}
