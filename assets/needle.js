/* DMM homepage: "What moves the needle". Sample inquiries without and with DMM agents, money counters, and an
   example booking-rate chart. Every figure is an illustration, labeled as such. Mounts into #needle-demo. */
(function () {
  var root = document.getElementById('needle-demo');
  if (!root) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Each inquiry: channel, time, message, value, waiting state (without), answer time, outcome (with)
  var V = {
    'real-estate': { label: 'Realtors & Property Mgmt', unit: 'commission and rent at stake', rate: [41, 45, 49, 52, 55, 57], base: 'Start',
      q: [['Website', '9:12 pm', 'Is the 2-bedroom on Elm still available?', 2400, 'Seen the next morning', 7, 'Showing booked, Sat 11:00'],
          ['Zillow', '7:48 am', 'We are pre-approved. Can we tour this week?', 3100, 'Sat in a shared inbox', 9, 'Tour booked, Thu 5:30'],
          ['Text', '10:02 pm', 'My kitchen sink is leaking', 350, 'Voicemail, no callback', 6, 'Urgent, plumber sent'],
          ['Call', '6:15 pm', 'What would my house list for?', 4200, 'Missed call', 11, 'Comps sent, follow-up Monday']] },
    'med-spas': { label: 'Med Spas', unit: 'in treatments asked about', rate: [48, 51, 54, 57, 60, 62], base: 'Start',
      q: [['Instagram', '9:04 pm', 'How much is lip filler?', 750, 'Answered 2 days later', 8, 'Consult booked, Thu 4:30'],
          ['Website', '11:20 am', 'Do you have Saturday openings for Botox?', 480, 'Waiting for the front desk', 6, 'Booked, Sat 10:15'],
          ['Text', '8:37 pm', 'Is there a membership with facials?', 1200, 'No reply', 9, 'Membership consult, Fri 2:00'],
          ['Call', '1:10 pm', 'Can I move my appointment?', 390, 'Voicemail during treatments', 7, 'Options sent, follow-up Friday']] },
    'home-services': { label: 'Home Services', unit: 'in jobs requested', rate: [38, 43, 47, 50, 53, 55], base: 'Start',
      q: [['Call', '10:41 pm', 'No heat in the house, can someone come?', 650, 'Missed, crew off shift', 10, 'Emergency visit, 7:30 am'],
          ['Website', '2:05 pm', 'Quote for a new water heater?', 2200, 'Callback the next day', 8, 'Estimate booked, Wed 9:00'],
          ['Text', '6:22 pm', 'AC is making a rattling noise', 420, 'No reply', 6, 'Visit booked, Thu 1:00'],
          ['Call', '12:30 pm', 'Do you service Bloomfield?', 300, 'On hold, hung up', 7, 'Answered, follow-up tomorrow']] },
    'health-wellness': { label: 'Health & Wellness', unit: 'in programs asked about', rate: [44, 47, 51, 54, 56, 58], base: 'Start',
      q: [['Website', '9:50 pm', 'Which program helps with better sleep?', 900, 'Answered after the weekend', 9, 'Consult booked, Mon 6:00'],
          ['Instagram', '7:15 am', 'Do you take walk-ins on Sunday?', 60, 'No reply', 6, 'Class booked, Sun 9:00'],
          ['Text', '5:40 pm', 'Can I pause my membership?', 180, 'Waiting for a manager', 7, 'Paused, kept as a member'],
          ['Call', '3:25 pm', 'What does a first visit include?', 250, 'Voicemail', 8, 'Details sent, follow-up Wednesday']] }
  };
  var ORDER = ['real-estate', 'med-spas', 'home-services', 'health-wellness'];

  var css = '.nd{--nb:#0d0a18;--nr:#ffffff0d;--nl:#c9b6f529;--ni:#f6f2ff;--nm:#b8aad6;--nv:#c9b6f5;--nok:#7be3b4;--nw:#ffbd7a;--nh:#ff92a5;position:relative;overflow:hidden;isolation:isolate;border-radius:24px;border:1px solid var(--nl);background:radial-gradient(70% 60% at 0 0,#7c3aed40,#7c3aed00 60%),radial-gradient(60% 50% at 100% 100%,#d946ef1f,#d946ef00 60%),var(--nb);color:var(--ni);padding:22px;box-shadow:0 30px 70px rgba(23,19,33,.28),inset 0 1px 0 #ffffff24;font:15px/1.45 Inter,system-ui,sans-serif;text-align:left}' +
    '.nd>*{position:relative;z-index:1}.nd>.nd-lines{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}.nd-lines path{fill:none;stroke:var(--nv);stroke-width:1.2;opacity:.14}.nd-lines .go{stroke:url(#ndGlow);stroke-width:2.2;opacity:.9;stroke-dasharray:14 86;animation:ndRun 10s linear infinite}.nd-lines .go.b{animation-duration:14s;animation-delay:-5s}' +
    '@keyframes ndRun{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}' +
    '.nd-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:16px}.nd-vs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px}' +
    '.nd button{font:500 13.5px/1 Inter,sans-serif;cursor:pointer;color:var(--ni);background:var(--nr);border:1px solid var(--nl);border-radius:999px;padding:9px 14px;white-space:nowrap;min-height:38px;transition:background .2s,border-color .2s,box-shadow .2s}.nd button:hover{border-color:var(--nv)}.nd button:focus-visible{outline:2px solid var(--nv);outline-offset:2px}' +
    '.nd .nd-vs button[aria-pressed=true]{background:linear-gradient(135deg,#6d28d9,#a855f7);border-color:transparent;color:#fff;box-shadow:0 6px 18px #7c3aed59}' +
    '.nd-sw{display:inline-flex;padding:4px;border-radius:999px;background:var(--nr);border:1px solid var(--nl)}.nd .nd-sw button{border:0;background:none;min-height:34px}.nd .nd-sw button[aria-pressed=true]{background:var(--nv);color:var(--nb);font-weight:600}' +
    '.nd-grid{display:grid;grid-template-columns:1.25fr 1fr;gap:14px}.nd-p{background:var(--nr);border:1px solid var(--nl);border-radius:16px;padding:16px}.nd-p h4{margin:0 0 12px;font:600 13px/1 Inter,sans-serif;color:var(--nm);letter-spacing:.02em}' +
    '.nd-q{list-style:none;margin:0;padding:0;display:grid;gap:9px}.nd-q li{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:11px 12px;border-radius:12px;background:#ffffff08;border:1px solid var(--nl);animation:ndIn .5s cubic-bezier(.2,.8,.2,1) both}' +
    '.nd-q .m{font-size:14px}.nd-q .c{font:600 10.5px/1 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--nv)}.nd-q .c span{color:var(--nm);font-weight:500;letter-spacing:0;text-transform:none;margin-left:6px}' +
    '.nd-q .s{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px}.nd-q .t{font:700 11px/1 Inter,sans-serif;padding:4px 8px;border-radius:999px}.nd-q .t.ok{background:#7be3b422;color:var(--nok)}.nd-q .t.bad{background:#ff92a522;color:var(--nh)}' +
    '.nd-q .v{font:600 13px/1 Inter,sans-serif;color:var(--nm);font-variant-numeric:tabular-nums}' +
    '@keyframes ndIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '.nd-money{display:grid;gap:10px;margin-bottom:14px}.nd-k{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:12px 14px;border-radius:12px;background:#ffffff08;border:1px solid var(--nl)}.nd-k small{color:var(--nm);font-size:12.5px}.nd-k b{font:700 24px/1 Poppins,Inter,sans-serif;font-variant-numeric:tabular-nums}.nd-k.ok b{color:var(--nok)}.nd-k.bad b{color:var(--nh)}' +
    '.nd-ch svg{width:100%;height:auto;display:block}.nd-ch .ln{fill:none;stroke:url(#ndLine);stroke-width:3;stroke-linecap:round;stroke-dasharray:600;stroke-dashoffset:600;transition:stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)}.nd-ch.on .ln{stroke-dashoffset:0}' +
    '.nd-ch .ax{stroke:var(--nl)}.nd-ch text{fill:var(--nm);font:500 10px Inter,sans-serif}.nd-ch .dot{fill:var(--nok)}.nd-ch .lab{fill:var(--ni);font:700 12px Inter,sans-serif}' +
    '.nd-note{margin:14px 0 0;font-size:12px;color:var(--nm)}' +
    '@media (max-width:860px){.nd-grid{grid-template-columns:1fr}.nd{padding:16px;border-radius:20px}}' +
    '@media (prefers-reduced-motion:reduce){.nd *{animation:none!important;transition:none!important}.nd-ch .ln{stroke-dashoffset:0}}';
  var st = document.createElement('style'); st.id = 'needle-css'; st.textContent = css; document.head.appendChild(st);

  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var money = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var S = { v: 'real-estate', on: true };
  var LINES = '<svg class="nd-lines" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="ndGlow" x1="0" x2="1"><stop offset="0" stop-color="#c9b6f5" stop-opacity="0"/><stop offset=".5" stop-color="#e9d5ff"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></linearGradient></defs>' +
    ['M-50 540C260 420 540 640 840 470S1160 230 1260 300', 'M-60 160C240 80 460 300 720 220S1090 20 1260 100'].map(function (d, i) { return '<path d="' + d + '" pathLength="100"/><path class="go ' + (i ? 'b' : '') + '" d="' + d + '" pathLength="100"/>'; }).join('') + '</svg>';

  function chart(r) {
    var W = 320, H = 150, L = 30, B = 124, T = 18, mx = 70, mn = 30;
    var x = function (i) { return L + i * ((W - L - 14) / (r.length - 1)); }, y = function (v) { return B - (v - mn) / (mx - mn) * (B - T); };
    var d = r.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Example business: share of inquiries that book rises from ' + r[0] + '% in month 1 to ' + r[r.length - 1] + '% in month 6"><defs><linearGradient id="ndLine" x1="0" x2="1"><stop offset="0" stop-color="#a855f7"/><stop offset="1" stop-color="#7be3b4"/></linearGradient></defs>' +
      [30, 50, 70].map(function (v) { return '<line class="ax" x1="' + L + '" x2="' + (W - 8) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="0" y="' + (y(v) + 3) + '">' + v + '%</text>'; }).join('') +
      r.map(function (v, i) { return '<text x="' + (x(i) - 8) + '" y="' + (H - 6) + '">M' + (i + 1) + '</text>'; }).join('') +
      '<path class="ln" d="' + d + '"/><circle class="dot" cx="' + x(r.length - 1) + '" cy="' + y(r[r.length - 1]) + '" r="4.5"/><text class="lab" x="' + (x(r.length - 1) - 30) + '" y="' + (y(r[r.length - 1]) - 10) + '">' + r[r.length - 1] + '%</text></svg>';
  }

  function draw() {
    var d = V[S.v], total = d.q.reduce(function (a, q) { return a + q[3]; }, 0);
    var fol = d.q[3][3], booked = S.on ? total - fol : 0, waiting = S.on ? 0 : total, follow = S.on ? fol : 0;
    root.innerHTML = '<div class="nd">' + LINES +
      '<div class="nd-bar"><div class="nd-vs" role="group" aria-label="Choose an industry">' + ORDER.map(function (k) { return '<button type="button" data-v="' + k + '" aria-pressed="' + (k === S.v) + '">' + esc(V[k].label) + '</button>'; }).join('') + '</div>' +
      '<div class="nd-sw" role="group" aria-label="Compare"><button type="button" data-on="0" aria-pressed="' + !S.on + '">Without agents</button><button type="button" data-on="1" aria-pressed="' + S.on + '">With DMM agents</button></div></div>' +
      '<div class="nd-grid"><div class="nd-p"><h4>' + (S.on ? 'Every inquiry answered in seconds' : 'Inquiries scattered across channels') + '</h4><ul class="nd-q">' +
      d.q.map(function (q, i) {
        return '<li style="animation-delay:' + (i * 0.12) + 's"><span class="c">' + esc(q[0]) + '<span>' + esc(q[1]) + '</span></span><span class="v">' + money(q[3]) + '</span><span class="m" style="grid-column:1/-1">\u201c' + esc(q[2]) + '\u201d</span><span class="s">' +
          (S.on ? '<span class="t ok">Answered in ' + q[5] + ' sec</span>' + esc(q[6]) : '<span class="t bad">' + esc(q[4]) + '</span>No booking yet') + '</span></li>';
      }).join('') + '</ul></div>' +
      '<div><div class="nd-money"><div class="nd-k bad"><small>Waiting on a reply</small><b data-n="' + waiting + '">' + money(S.on ? total : 0) + '</b></div><div class="nd-k ok"><small>Booked</small><b data-n="' + booked + '">' + money(S.on ? 0 : total) + '</b></div><div class="nd-k"><small>Following up</small><b data-n="' + follow + '">' + money(S.on ? 0 : fol) + '</b></div><div class="nd-k"><small>Total ' + esc(d.unit) + '</small><b>' + money(total) + '</b></div></div>' +
      '<div class="nd-p nd-ch"><h4>Share of inquiries that book, example business using agents</h4>' + chart(d.rate) + '</div></div></div>' +
      '<p class="nd-note">Sample inquiries and numbers for illustration, not client results. Results depend on your business, your volume and your team\u2019s follow-through.</p></div>';
    // count the money toward the chosen state, and draw the chart line
    root.querySelectorAll('.nd-k b[data-n]').forEach(function (el) {
      var to = +el.getAttribute('data-n'), from = +el.textContent.replace(/[^0-9]/g, ''), t0 = null;
      if (reduce) { el.textContent = money(to); return; }
      (function step(t) { t0 = t0 || t; var p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3); el.textContent = money(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); })(performance.now());
    });
    var ch = root.querySelector('.nd-ch'); requestAnimationFrame(function () { requestAnimationFrame(function () { ch && ch.classList.add('on'); }); });
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { S.v = b.dataset.v; draw(); }
    else if (b.dataset.on) { S.on = b.dataset.on === '1'; draw(); }
  });

  var fb = document.getElementById('needle-fallback'); if (fb) fb.hidden = true;
  // Start on "Without", then flip to "With" once the section is on screen, so the change is seen.
  S.on = false; draw();
  if (!reduce && 'IntersectionObserver' in window) {
    var seen = false, io = new IntersectionObserver(function (es) { if (es[0].isIntersecting && !seen) { seen = true; setTimeout(function () { S.on = true; draw(); }, 1400); io.disconnect(); } }, { threshold: 0.45 });
    io.observe(root);
  } else { S.on = true; draw(); }
})();
