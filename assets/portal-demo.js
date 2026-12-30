/* DMM homepage: simulated client portal. Visitors switch industry and light/dark, and watch sample activity arrive.
   All data is invented for illustration. Mounts into #pdemo; the static dashboard inside stays as the no-script fallback. */
(function () {
  var root = document.getElementById('pdemo');
  if (!root) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var V = {
    'med-spas': { label: 'Med Spas', biz: 'Aurora Med Spa', agents: ['Customer service', 'Lead follow-up', 'Retention'],
      kpis: [['New inquiries', 128, ''], ['Appointments booked', 46, ''], ['Clients won back', 19, ''], ['Revenue influenced', 18400, '$']],
      usage: [['AI conversations', 812, 1200], ['Treatment previews', 87, 100], ['Voice minutes', 410, 720]],
      offer: 'Add 250 treatment previews',
      approvals: [['January membership promo email', 'Retention agent draft'], ['Updated answers about lip filler aftercare', 'Reviewed by your injector']],
      convs: [['Chat', 'Do you offer evening consultations?', 'ok', 'Booked'], ['Call', 'How much is the monthly membership?', 'hot', 'Ready to book'], ['Text', 'Can I move my appointment to Friday?', 'ok', 'Rescheduled'], ['Chat', 'What should I know before my first visit?', 'wait', 'Handed to your team'], ['Call', 'Do you have openings this Saturday?', 'ok', 'Booked'], ['Chat', 'Is there a package for three sessions?', 'hot', 'Ready to book'], ['Text', 'It has been a while, any specials?', 'ok', 'Rebooked']] },
    'health-wellness': { label: 'Health & Wellness', biz: 'Balance Wellness Studio', agents: ['Intake', 'Booking', 'Follow-up'],
      kpis: [['New inquiries', 94, ''], ['Consultations booked', 31, ''], ['Programs renewed', 14, ''], ['Revenue influenced', 12600, '$']],
      usage: [['AI conversations', 640, 1200], ['Intake forms completed', 77, 150], ['Voice minutes', 260, 720]],
      offer: 'Add more conversations',
      approvals: [['New-client welcome series', 'Follow-up agent draft'], ['Program FAQ wording', 'No medical claims, checked']],
      convs: [['Chat', 'Which program is right for better sleep?', 'hot', 'Consult offered'], ['Text', 'Can I pause my membership for a month?', 'ok', 'Paused'], ['Call', 'Do you take walk-ins on Sunday?', 'ok', 'Answered'], ['Chat', 'What does the first visit include?', 'ok', 'Booked'], ['Chat', 'Is this right for me with a knee injury?', 'wait', 'Handed to your team'], ['Text', 'Can I bring a friend to class?', 'ok', 'Answered']] },
    'real-estate': { label: 'Realtors & Property Mgmt', biz: 'Harbor Realty & Property Management', agents: ['Lead response', 'Showings', 'Tenant requests', 'Rent reminders'],
      kpis: [['New buyer and renter leads', 214, ''], ['Showings booked', 38, ''], ['Avg. first response', 48, 's'], ['Maintenance requests sorted', 27, '']],
      usage: [['AI conversations', 1104, 1200], ['Tenant messages', 386, 600], ['Staged listing photos', 61, 80], ['Voice minutes', 530, 720]],
      offer: 'Move up to more conversations',
      approvals: [['Lease renewal reminders to 32 tenants', 'Rent reminders agent draft'], ['Open house follow-up email', 'Lead response agent draft'], ['Listing description: 14 Elm St', 'AI-assisted, labeled']],
      convs: [['Chat', 'Is the 2-bedroom on Elm still available?', 'hot', 'Showing offered'], ['Text', 'My kitchen sink is leaking', 'wait', 'Urgent, sent to maintenance'], ['Text', 'Can I see the condo Saturday at 11?', 'ok', 'Showing booked'], ['Chat', 'Can I renew my lease early?', 'ok', 'Renewal sent'], ['Call', 'We are pre-approved, what is next?', 'hot', 'Agent notified'], ['Chat', 'Do you allow pets in the Maple units?', 'ok', 'Answered'], ['Text', 'When is rent due this month?', 'ok', 'Answered'], ['Call', 'What would my house list for?', 'hot', 'Valuation booked'], ['Text', 'The hallway light is out in building B', 'wait', 'Work order created']] },
    architects: { label: 'Architects', biz: 'Linea Design Studio', agents: ['Project intake', 'Scheduling', 'Follow-up'],
      kpis: [['Project inquiries', 41, ''], ['Consultations booked', 12, ''], ['Briefs completed', 18, ''], ['Concept renders', 34, '']],
      usage: [['AI conversations', 290, 400], ['Concept renders', 34, 40], ['Staged room images', 22, 60]],
      offer: 'Add 20 concept renders',
      approvals: [['Render set: Hillside residence', 'Concept, not for construction'], ['Inquiry reply template', 'Intake agent draft']],
      convs: [['Chat', 'Do you take on kitchen and bath remodels?', 'ok', 'Brief started'], ['Chat', 'What is your typical design fee?', 'hot', 'Consult offered'], ['Call', 'Can we meet on site next week?', 'ok', 'Consult booked'], ['Chat', 'We have a lot in Montclair, where do we start?', 'hot', 'Brief started'], ['Text', 'Can you share the updated render?', 'wait', 'Sent to the studio']] },
    'home-services': { label: 'Home Services', biz: 'Summit HVAC & Plumbing', agents: ['Call answering', 'Estimates', 'Reviews'],
      kpis: [['Estimate requests', 176, ''], ['Jobs booked', 63, ''], ['After-hours calls answered', 58, ''], ['New 5-star reviews', 22, '']],
      usage: [['AI conversations', 930, 1200], ['Voice minutes', 690, 720], ['Review requests sent', 140, 300]],
      offer: 'Add 300 voice minutes',
      approvals: [['Winter tune-up promo text', 'Estimates agent draft'], ['Reply to a 3-star review', 'Reviews agent draft']],
      convs: [['Call', 'No heat in the house, can someone come today?', 'hot', 'Emergency dispatched'], ['Chat', 'How much for a water heater install?', 'hot', 'Estimate booked'], ['Call', 'Do you service Bloomfield?', 'ok', 'Answered'], ['Text', 'Can the tech come after 5?', 'ok', 'Rescheduled'], ['Call', 'My AC is making a noise', 'ok', 'Visit booked'], ['Chat', 'Do you offer financing?', 'wait', 'Sent to the office']] },
    cpas: { label: 'CPAs', biz: 'Northgate Tax & Advisory', agents: ['Scheduling', 'Document reminders', 'Client questions'],
      kpis: [['Client questions answered', 312, ''], ['Appointments booked', 88, ''], ['Document reminders sent', 540, ''], ['Hours saved', 61, '']],
      usage: [['AI conversations', 1010, 1200], ['Reminder messages', 540, 800], ['Voice minutes', 220, 720]],
      offer: 'Add busy-season capacity',
      approvals: [['Busy-season reminder sequence', 'No tax data included'], ['Extension deadline notice', 'Scheduling agent draft']],
      convs: [['Chat', 'When is my appointment with the team?', 'ok', 'Answered'], ['Text', 'I still need to send my W-2, where?', 'ok', 'Upload link sent'], ['Call', 'Can I book a planning call in March?', 'ok', 'Booked'], ['Chat', 'Do you work with small businesses?', 'hot', 'Consult offered'], ['Chat', 'What did my return show for 2025?', 'wait', 'Handed to your CPA']] },
    franchises: { label: 'Franchises', biz: 'Fresh Fold Laundry (6 locations)', agents: ['Every-location answering', 'Booking', 'Reviews'],
      kpis: [['Inquiries, all locations', 486, ''], ['Bookings', 172, ''], ['Same-answer rate', 98, '%'], ['Reviews requested', 260, '']],
      usage: [['AI conversations', 2410, 3000], ['Voice minutes', 1320, 1800], ['Review requests sent', 260, 500]],
      offer: 'Add a location',
      approvals: [['Grand opening post: location 7', 'Content agent draft'], ['Holiday hours, all locations', 'Ready to publish']],
      convs: [['Chat', 'What time does the Clifton location close?', 'ok', 'Answered'], ['Text', 'Do you offer pickup and delivery?', 'hot', 'Signup offered'], ['Call', 'Are prices the same at every location?', 'ok', 'Answered'], ['Chat', 'I left a jacket at the Nutley store', 'wait', 'Sent to the location'], ['Chat', 'Can I book a pickup tomorrow?', 'ok', 'Booked']] }
  };
  var ORDER = ['real-estate', 'med-spas', 'health-wellness', 'architects', 'home-services', 'cpas', 'franchises'];
  var HOURS = ['6a', '8a', '10a', '12p', '2p', '4p', '6p', '8p', '10p', '12a'];

  var css = '.pd{--pbg:#0d0a18;--pr:#ffffff0d;--pl:#c9b6f529;--pi:#f6f2ff;--pm:#b8aad6;--pv:#c9b6f5;--pok:#7be3b4;--pw:#ffbd7a;--ph:#ff92a5;border-radius:24px;border:1px solid var(--pl);background:radial-gradient(70% 60% at 100% 0,#7c3aed40,#7c3aed00 60%),radial-gradient(60% 50% at 0 100%,#d946ef1f,#d946ef00 60%),var(--pbg);color:var(--pi);padding:20px;box-shadow:0 30px 70px rgba(23,19,33,.28),inset 0 1px 0 #ffffff24;font:15px/1.45 Inter,system-ui,sans-serif;text-align:left;transition:background .4s,color .4s}' +
    '.pd[data-look=light]{--pbg:#fbf9ff;--pr:#f3edfe;--pl:#6d28d924;--pi:#171321;--pm:#5b4f73;--pv:#6d28d9;--pok:#08704a;--pw:#994200;--ph:#b3203a;box-shadow:0 30px 70px rgba(76,29,149,.16),inset 0 1px 0 #fff;background:radial-gradient(70% 60% at 100% 0,#c9b6f566,#c9b6f500 60%),var(--pbg)}' +
    '.pd{position:relative;overflow:hidden;isolation:isolate}.pd>*{position:relative;z-index:1}.pd>.pd-lines{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}' +
    '.pd-lines path{fill:none;stroke:var(--pv);stroke-width:1.2;opacity:.16}.pd-lines .go{stroke:url(#pdGlow);stroke-width:2.2;opacity:.9;stroke-dasharray:14 86;animation:pdRun 9s linear infinite}.pd-lines .go.b{animation-duration:13s;animation-delay:-4s}.pd-lines .go.c{animation-duration:11s;animation-delay:-7s;animation-direction:reverse}' +
    '@keyframes pdRun{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}.pd[data-look=light] .pd-lines path{opacity:.22}.pd[data-look=light] .pd-lines .go{opacity:.7}' +
    '.pd-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:14px}.pd-bar .pd-lbl{font:600 11px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--pm);margin-right:2px}' +
    '.pd-vs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:1 1 360px;padding:2px}.pd-vs::-webkit-scrollbar{display:none}' +
    '.pd button{font:500 13.5px/1 Inter,sans-serif;cursor:pointer;color:var(--pi);background:var(--pr);border:1px solid var(--pl);border-radius:999px;padding:9px 14px;white-space:nowrap;min-height:38px;transition:background .2s,border-color .2s,color .2s,box-shadow .2s}' +
    '.pd button:hover{border-color:var(--pv)}.pd button:focus-visible{outline:2px solid var(--pv);outline-offset:2px}' +
    '.pd .pd-vs button[aria-pressed=true],.pd .pd-tabs button[aria-selected=true]{background:linear-gradient(135deg,#6d28d9,#a855f7);border-color:transparent;color:#fff;box-shadow:0 6px 18px #7c3aed59}' +
    '.pd-look{display:inline-flex;border:1px solid var(--pl);border-radius:999px;padding:3px;background:var(--pr)}.pd .pd-look button{border:0;background:none;min-height:32px;padding:6px 12px}.pd .pd-look button[aria-pressed=true]{background:var(--pv);color:var(--pbg)}' +
    '.pd-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:14px 16px;border-radius:16px;background:var(--pr);border:1px solid var(--pl);margin-bottom:14px}' +
    '.pd-head h4{margin:0;font:600 17px/1.2 Poppins,Inter,sans-serif}.pd-head small{display:block;color:var(--pm);font-size:12.5px;margin-top:3px}' +
    '.pd-live{font:700 11px/1 Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--pok);display:inline-flex;align-items:center;gap:7px}.pd-live i{width:8px;height:8px;border-radius:50%;background:var(--pok);box-shadow:0 0 0 0 var(--pok);animation:pdPulse 2s infinite}' +
    '@keyframes pdPulse{0%{box-shadow:0 0 0 0 #7be3b488}70%{box-shadow:0 0 0 9px #7be3b400}100%{box-shadow:0 0 0 0 #7be3b400}}' +
    '.pd-tabs{display:flex;gap:6px;margin-bottom:14px;overflow-x:auto;scrollbar-width:none}' +
    '.pd-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}' +
    '.pd-k{background:var(--pr);border:1px solid var(--pl);border-radius:14px;padding:13px 14px}.pd-k small{display:block;color:var(--pm);font-size:12px}.pd-k b{display:block;font:700 26px/1.1 Poppins,Inter,sans-serif;margin-top:5px;font-variant-numeric:tabular-nums;transition:color .4s}.pd-k b.up{color:var(--pok)}' +
    '.pd-cols{display:grid;grid-template-columns:1fr 1.35fr;gap:12px}.pd-p{background:var(--pr);border:1px solid var(--pl);border-radius:14px;padding:14px 16px}.pd-p h5{margin:0 0 12px;font:600 13px/1 Inter,sans-serif;color:var(--pm)}' +
    '.pd-bars{display:flex;align-items:flex-end;gap:7px;height:130px;padding-bottom:18px}.pd-bars span{position:relative;flex:1;border-radius:5px 5px 0 0;background:linear-gradient(180deg,#a855f7,#6d28d9);transition:height .6s cubic-bezier(.2,.8,.2,1)}.pd-bars span i{position:absolute;left:50%;bottom:-18px;transform:translateX(-50%);font:400 10px/1 Inter,sans-serif;font-style:normal;color:var(--pm)}' +
    '.pd-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}.pd-list li{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;font-size:13.5px;padding:8px 10px;border-radius:10px;background:var(--pr);border:1px solid transparent}' +
    '.pd-list li.new{animation:pdIn .7s cubic-bezier(.2,.8,.2,1);border-color:var(--pv)}@keyframes pdIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}' +
    '.pd-ch{font:600 10.5px/1 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--pv);border:1px solid var(--pl);border-radius:999px;padding:4px 8px}' +
    '.pd-st{font:600 12px/1.2 Inter,sans-serif;white-space:nowrap}.pd-st.ok{color:var(--pok)}.pd-st.hot{color:var(--pw)}.pd-st.wait{color:var(--pm)}' +
    '.pd-m{margin-bottom:16px}.pd-m:last-child{margin-bottom:0}.pd-m .t{display:flex;justify-content:space-between;gap:10px;font-size:14px;margin-bottom:7px}.pd-m .t span:last-child{color:var(--pm);font-variant-numeric:tabular-nums}' +
    '.pd-meter{height:9px;border-radius:9px;background:var(--pl);overflow:hidden}.pd-meter i{display:block;height:100%;border-radius:9px;background:var(--pv);transition:width .6s}.pd-meter.warn i{background:var(--pw)}' +
    '.pd-alert{margin-top:10px;padding:10px 12px;border-radius:12px;border:1px solid var(--pw);display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;font-size:13.5px}' +
    '.pd-ap{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;padding:12px 0;border-top:1px solid var(--pl)}.pd-ap:first-of-type{border-top:0}.pd-ap small{display:block;color:var(--pm);font-size:12.5px}.pd-ap .done{color:var(--pok);font-weight:600;font-size:13.5px}' +
    '.pd-agents{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.pd-agents span{font-size:12px;padding:4px 9px;border-radius:999px;border:1px solid var(--pl);color:var(--pm)}' +
    '.pd-note{margin-top:12px;font-size:12px;color:var(--pm)}.pd-toast{margin-top:10px;font-size:13px;color:var(--pok);min-height:18px}' +
    '@media (max-width:560px){.pd-list li{grid-template-columns:auto 1fr;row-gap:4px}.pd-list .pd-st{grid-column:2}.pd-k b{font-size:22px}}' +
    '@media (max-width:820px){.pd-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.pd-cols{grid-template-columns:1fr}.pd{padding:14px;border-radius:20px}}' +
    '@media (prefers-reduced-motion:reduce){.pd *{animation:none!important;transition:none!important}}';
  var st = document.createElement('style'); st.id = 'portal-demo-css'; st.textContent = css; document.head.appendChild(st);

  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var fmt = function (n, u) { return u === '$' ? '$' + Math.round(n).toLocaleString('en-US') : Math.round(n).toLocaleString('en-US') + (u === 's' ? ' sec' : u === '%' ? '%' : ''); };
  var S = { v: 'real-estate', tab: 'overview', look: 'dark', data: null, bars: null, feed: [], pool: 0, ok: {} };

  function load(v) {
    var d = V[v]; S.v = v; S.ok = {};
    S.data = JSON.parse(JSON.stringify(d));
    var seed = v.length * 7; S.bars = HOURS.map(function (_, i) { return 18 + ((i * 37 + seed) % 55) + (i > 5 && i < 9 ? 22 : 0); });
    S.feed = d.convs.slice(0, 4); S.pool = 4;
  }

  function overview() {
    var d = S.data;
    return '<div class="pd-kpis">' + d.kpis.map(function (k, i) { return '<div class="pd-k"><small>' + esc(k[0]) + '</small><b data-k="' + i + '">' + fmt(k[1], k[2]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="pd-cols"><div class="pd-p"><h5>Conversations by hour</h5><div class="pd-bars">' + S.bars.map(function (h, i) { return '<span style="height:' + Math.min(100, h) + '%"><i>' + HOURS[i] + '</i></span>'; }).join('') + '</div></div>' +
      '<div class="pd-p"><h5>Latest activity</h5>' + list(4) + '</div></div>';
  }
  function list(n) { return '<ul class="pd-list">' + S.feed.slice(0, n).map(function (c, i) { return '<li' + (i === 0 && c.fresh ? ' class="new"' : '') + '><span class="pd-ch">' + esc(c[0]) + '</span><span>' + esc(c[1]) + '</span><span class="pd-st ' + c[2] + '">' + esc(c[3]) + '</span></li>'; }).join('') + '</ul>'; }
  function convs() { return '<div class="pd-p"><h5>Every conversation, on the record</h5>' + list(8) + '<p class="pd-note">In the real portal you can open any chat or call to read or listen to it.</p></div>'; }
  function usage() {
    var d = S.data, near = null;
    var rows = d.usage.map(function (u) { var r = u[1] / u[2]; if (r >= 0.8 && !near) near = u; return '<div class="pd-m"><div class="t"><span>' + esc(u[0]) + '</span><span>' + fmt(u[1]) + ' of ' + fmt(u[2]) + '</span></div><div class="pd-meter' + (r >= 0.8 ? ' warn' : '') + '"><i style="width:' + Math.min(100, r * 100) + '%"></i></div></div>'; }).join('');
    return '<div class="pd-p"><h5>This month\u2019s usage</h5>' + rows + (near ? '<div class="pd-alert"><span>You\u2019ve used ' + Math.round(near[1] / near[2] * 100) + '% of your ' + esc(near[0].replace(/^[A-Z][a-z]/, function (w) { return w.toLowerCase(); })) + '.</span><button type="button" data-act="more">' + esc(d.offer) + '</button></div>' : '') + '<div class="pd-toast" aria-live="polite"></div></div>';
  }
  function approvals() {
    return '<div class="pd-p"><h5>Needs your approval</h5>' + S.data.approvals.map(function (a, i) { return '<div class="pd-ap"><div>' + esc(a[0]) + '<small>' + esc(a[1]) + '</small></div>' + (S.ok[i] ? '<span class="done">Approved</span>' : '<button type="button" data-ok="' + i + '">Approve</button>') + '</div>'; }).join('') +
      '<p class="pd-note">Nothing goes out to your clients until you approve it.</p></div>';
  }

var LINES = '<svg class="pd-lines" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="pdGlow" x1="0" x2="1"><stop offset="0" stop-color="#c9b6f5" stop-opacity="0"/><stop offset=".5" stop-color="#e9d5ff"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></linearGradient></defs>' +
    ['M-50 620C250 470 520 700 820 520S1150 260 1260 330', 'M-60 210C220 120 430 330 700 250S1080 40 1260 120', 'M-40 760C300 640 640 820 940 690S1180 560 1260 600', 'M180 -40C260 200 140 420 300 640S520 860 600 900'].map(function (d, i) {
      return '<path d="' + d + '" pathLength="100"/>' + (i < 3 ? '<path class="go ' + ['a', 'b', 'c'][i] + '" d="' + d + '" pathLength="100"/>' : '');
    }).join('') + '</svg>';
  function draw() {
    var d = S.data, tabs = [['overview', 'Overview'], ['convs', 'Conversations'], ['usage', 'Usage'], ['approvals', 'Approvals']];
    var body = { overview: overview, convs: convs, usage: usage, approvals: approvals }[S.tab]();
    root.innerHTML = '<div class="pd" data-look="' + S.look + '">' + LINES +
      '<div class="pd-bar"><span class="pd-lbl">See it for</span><div class="pd-vs" role="group" aria-label="Choose an industry">' + ORDER.map(function (k) { return '<button type="button" data-v="' + k + '" aria-pressed="' + (k === S.v) + '">' + esc(V[k].label) + '</button>'; }).join('') + '</div>' +
      '<div class="pd-look" role="group" aria-label="Portal theme"><button type="button" data-look="dark" aria-pressed="' + (S.look === 'dark') + '">Dark</button><button type="button" data-look="light" aria-pressed="' + (S.look === 'light') + '">Light</button></div></div>' +
      '<div class="pd-head"><div><h4>' + esc(d.biz) + '</h4><small>Sample client portal</small><div class="pd-agents">' + d.agents.map(function (a) { return '<span>' + esc(a) + ' agent</span>'; }).join('') + '</div></div><span class="pd-live"><i></i>' + (reduce ? 'Demo' : 'Live demo') + '</span></div>' +
      '<div class="pd-tabs" role="tablist" aria-label="Portal sections">' + tabs.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (t[0] === S.tab) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div role="tabpanel">' + body + '</div><p class="pd-note">Sample business and demo data, for illustration only.</p></div>';
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { load(b.dataset.v); draw(); }
    else if (b.dataset.look) { S.look = b.dataset.look; draw(); }
    else if (b.dataset.tab) { S.tab = b.dataset.tab; draw(); }
    else if (b.dataset.ok) { S.ok[b.dataset.ok] = true; draw(); }
    else if (b.dataset.act === 'more') { var t = root.querySelector('.pd-toast'); if (t) t.textContent = 'In your portal, this sends the request to DMM. Nothing is charged until we confirm.'; }
  });

  // Simulated live activity: a new conversation every few seconds while the demo is on screen.
  var onScreen = false;
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; }, { threshold: 0.3 }).observe(root);
  function tick() {
    if (!onScreen || document.hidden || reduce) return;
    var d = V[S.v], c = d.convs[S.pool % d.convs.length].slice(); S.pool++;
    c.fresh = true; S.feed.forEach(function (x) { x.fresh = false; }); S.feed.unshift(c); S.feed = S.feed.slice(0, 8);
    S.data.kpis[0][1] += 1; if (c[2] === 'ok' && S.data.kpis[1][2] === '') S.data.kpis[1][1] += 1;
    var h = (S.pool * 3) % HOURS.length; S.bars[h] = Math.min(100, S.bars[h] + 6);
    S.data.usage[0][1] = Math.min(S.data.usage[0][2], S.data.usage[0][1] + 1);
    if (S.tab !== 'overview' && S.tab !== 'convs') return;
    // Update in place, so a visitor's focus and scroll are never disturbed.
    var ul = root.querySelector('.pd-list'); if (ul) ul.outerHTML = list(S.tab === 'overview' ? 4 : 8);
    root.querySelectorAll('.pd-k b').forEach(function (el, i) { var k = S.data.kpis[i]; el.textContent = fmt(k[1], k[2]); });
    root.querySelectorAll('.pd-bars span').forEach(function (el, i) { el.style.height = Math.min(100, S.bars[i]) + '%'; });
    var k0 = root.querySelector('[data-k="0"]'); if (k0) { k0.classList.add('up'); setTimeout(function () { k0.classList.remove('up'); }, 900); }
  }
  setInterval(tick, 4200);

  load(S.v);
  var fb = document.getElementById('pdemo-fallback'); if (fb) fb.hidden = true;
  draw();
})();
