/* Hermi: the Digital Masterminds site assistant (chat + optional spoken conversation).
   - Loads after the page has finished loading, then waits for the browser to be idle.
   - Talks to the Hermi Worker at /api/orbi (override with window.ORBI_API).
   - Text-only by default. Voice starts only when the visitor taps "Talk with me",
     and the microphone only after they also tap "Start talking".
   - Respects prefers-reduced-motion. No cookies; the conversation lives in sessionStorage
     for this tab so it follows the visitor across pages. */
(function () {
  'use strict';
  if (window.__orbi) return;
  window.__orbi = true;

  var API = (window.ORBI_API || '/api/orbi').replace(/\/$/, '');
  var CSS_URL = '/assets/orbi/orbi.css?v=4';
  var CALC_URL = '/customer-calculator';
  var STORE = 'orbi_state_v1';
  var SESSION_KEY = 'orbi_session_v1';
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAGS = /\[(wave|vertical|estimate|point|lead-form|book|call)(?::([a-z0-9-]+))?\]/g;
  var PHONE = /(\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
  var PAGE_VERTICAL = { 'med-spas': 'med-spas', 'health-wellness': 'health-wellness', 'real-estate': 'real-estate', architects: 'architects', 'construction-home-services': 'construction', 'franchises-multi-locations': 'franchises', cpas: 'cpas', 'law-firms': 'law-firms', 'other-businesses': 'other' };
  var CHIPS = [
    ['med-spas', 'MedSpa', 'I run a MedSpa.'],
    ['health-wellness', 'Health & Wellness', 'I run a health and wellness clinic.'],
    ['real-estate', 'Real Estate', 'I\'m in real estate.'],
    ['architects', 'Architecture / Interiors', 'I run an architecture or interior design firm.'],
    ['construction', 'Construction & Home Services', 'I run a construction or home services company.'],
    ['franchises', 'Franchise / Multi-location', 'I run a franchise or multi-location business.'],
    ['cpas', 'CPA firm', 'I run a CPA firm.'],
    ['law-firms', 'Law firm', 'I run a law firm.'],
    ['other', 'Something else', 'I run a different kind of service business.']
  ];

  var GREET_NAME = { 'med-spas': 'MedSpa', architects: 'architecture and interior design', construction: 'construction and home services', franchises: 'multi-location', cpas: 'CPA firm', 'law-firms': 'law firm', 'real-estate': 'real estate', 'health-wellness': 'health and wellness' };
  var cfg = null, root, panel, log, input, sendBtn, voiceBtn, endBtn, tsBox;
  var avatars = [];
  var busy = false;
  var S = load() || { messages: [], vertical: null, tier: null, leadSubmitted: false, open: false, expanded: false, nudged: false, voice: false, lead: null, wantsCall: false };
  var pageSlug = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
  var pageVertical = PAGE_VERTICAL[pageSlug] || null;

  /* ---------------- storage ---------------- */
  function load() { try { return JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* private mode: chat still works for this page */ } }
  function getSession() { try { var s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); return s && s.exp > Date.now() + 60000 ? s.token : null; } catch (e) { return null; } }
  function setSession(token, ttl) { try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: token, exp: Date.now() + ttl * 1000 })); } catch (e) {} memToken = token; }
  function clearSession() { memToken = null; try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }
  var memToken = null;

  /* ---------------- helpers ---------------- */
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); }
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return '$' + Number(n).toLocaleString('en-US'); }
  function range(r) { return money(r[0]) + '–' + money(r[1]); }
  function noPhones(s) { return String(s).replace(PHONE, 'the Call us button'); }
  function telHref() { var a = document.querySelector('a[href^="tel:"]'); return a ? a.getAttribute('href') : 'tel:+19174982737'; }
  function attribution() { try { return JSON.parse(sessionStorage.getItem('dmm_attr') || 'null'); } catch (e) { return null; } }
  function bookingUrl() {
    var q = 'utm_source=website&utm_medium=orbi&utm_campaign=discovery-call';
    if (S.lead) ['firstname', 'lastname', 'email'].forEach(function (k) { if (S.lead[k]) q += '&' + k + '=' + encodeURIComponent(S.lead[k]); });
    return (cfg.bookingUrl || 'https://meetings-na2.hubspot.com/digital-masterminds') + '?' + q;
  }

  // Minimal, safe Markdown: paragraphs, **bold**, "- " lists, emails and site paths as links.
  function md(text) {
    var s = esc(noPhones(text));
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\[([^\]]+)\]\((https:\/\/www\.dmmkt\.tech[^\s)]*|\/[a-z0-9\-/#]*|mailto:[^\s)]+)\)/gi, '<a href="$2">$1</a>');
    s = s.replace(/(^|[\s(])([a-z0-9._%+-]+@dmmkt\.tech)\b/gi, '$1<a href="mailto:$2">$2</a>');
    s = s.replace(/(^|[\s(])(\/(?:customer-calculator|privacy-policy|ai-agents|contact-us|cookies|[a-z-]+)(?:#[a-z-]+)?)(?=[\s).,!?]|$)/g, '$1<a href="$2">$2</a>');
    return s.split(/\n{2,}/).map(function (block) {
      var lines = block.split('\n');
      if (lines.every(function (l) { return /^\s*[-•*]\s+/.test(l) || !l.trim(); })) {
        return '<ul>' + lines.filter(function (l) { return l.trim(); }).map(function (l) { return '<li>' + l.replace(/^\s*[-•*]\s+/, '') + '</li>'; }).join('') + '</ul>';
      }
      return '<p>' + lines.join('<br>') + '</p>';
    }).join('');
  }

  // Strip tags from streamed text. Holds back a trailing "[..." that may be a tag in progress.
  function parse(raw, final) {
    var tags = [], m;
    TAGS.lastIndex = 0;
    while ((m = TAGS.exec(raw))) tags.push({ name: m[1], arg: m[2] || null });
    var text = raw.replace(TAGS, '');
    if (!final) text = text.replace(/\[[a-z:-]{0,30}$/i, '');
    else text = text.replace(/\[[a-z-]+(?::[a-z0-9-]*)?\]?$/i, '');
    text = text.replace(/[ \t]+([.,!?;:])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
    return { text: text, tags: tags };
  }

  /* ---------------- avatar ---------------- */
  var MOUTH = {
    rest: ['M72 76 Q80 81 88 76', 1], M: ['M72 77.5 L88 77.5', 1],
    A: ['M71 74 Q80 72 89 74 Q87 85 80 85 Q73 85 71 74Z', 0], E: ['M69 75 Q80 73 91 75 Q87 81 80 81 Q73 81 69 75Z', 0],
    O: ['M75 73 Q80 70.5 85 73 Q87.5 79 80 83 Q72.5 79 75 73Z', 0], F: ['M72 75.5 Q80 75 88 75.5 Q85 79 80 79 Q75 79 72 75.5Z', 0]
  };
  function viseme(ch) {
    ch = (ch || '').toLowerCase();
    if ('ah'.indexOf(ch) > -1) return 'A';
    if ('eiy'.indexOf(ch) > -1) return 'E';
    if ('ouwq'.indexOf(ch) > -1) return 'O';
    if ('mbp'.indexOf(ch) > -1) return 'M';
    if ('fv'.indexOf(ch) > -1) return 'F';
    if (/[a-z0-9]/.test(ch)) return 'F';
    return 'rest';
  }
  var avN = 0;
  function avatarSvg() {
    var p = 'oa' + (avN++);
    return '<svg class="orbi-av" data-state="idle" viewBox="0 0 160 160" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="' + p + 'h" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#E4D9FB"/><stop offset="1" stop-color="#9B82E0"/></radialGradient>' +
      '<linearGradient id="' + p + 'v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34265A"/><stop offset="1" stop-color="#120C22"/></linearGradient>' +
      '<linearGradient id="' + p + 'w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EDE6FA"/><stop offset="1" stop-color="#8B6FD6"/></linearGradient>' +
      '<linearGradient id="' + p + 'r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B9A4F0"/><stop offset=".5" stop-color="#F1EBFF"/><stop offset="1" stop-color="#9C86E2"/></linearGradient>' +
      '<filter id="' + p + 'g" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<clipPath id="' + p + 'cb"><rect x="0" y="0" width="160" height="100"/></clipPath>' +
      '<clipPath id="' + p + 'cf"><rect x="0" y="100" width="160" height="60"/></clipPath>' +
      '</defs>' +
      '<g class="o-float">' +
      // ring, back half
      '<g transform="rotate(-10 80 100)"><ellipse clip-path="url(#' + p + 'cb)" cx="80" cy="100" rx="66" ry="17" fill="none" stroke="url(#' + p + 'r)" stroke-width="7" opacity=".85"/>' +
      '<circle class="o-moon-b" r="5" fill="#F5F0FF" filter="url(#' + p + 'g)"/></g>' +
      // wings
      '<g class="o-wing o-wing-l"><path d="M54 98 C40 96 24 86 12 66 C24 71 33 73 40 74 C29 66 22 56 18 44 C32 53 42 61 49 71 C45 62 43 53 44 44 C52 58 58 72 60 86 Z" fill="url(#' + p + 'w)" opacity=".95"/></g>' +
      '<g transform="matrix(-1 0 0 1 160 0)"><g class="o-wing o-wing-r"><path d="M54 98 C40 96 24 86 12 66 C24 71 33 73 40 74 C29 66 22 56 18 44 C32 53 42 61 49 71 C45 62 43 53 44 44 C52 58 58 72 60 86 Z" fill="url(#' + p + 'w)" opacity=".95"/></g></g>' +
      // pointing arm (behind the body)
      '<g class="o-arm"><rect x="80" y="104.5" width="46" height="7" rx="3.5" fill="#D9CCF7"/><circle cx="126" cy="108" r="5.5" fill="#F1EBFF"/></g>' +
      // body
      '<ellipse cx="80" cy="112" rx="21" ry="17" fill="url(#' + p + 'h)"/>' +
      '<circle cx="80" cy="108" r="4.2" fill="#2A1E45" stroke="#C9B6F5" stroke-width="1.2"/>' +
      // antenna
      '<line x1="80" y1="30" x2="80" y2="17" stroke="#B9A4F0" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle class="o-bulb" cx="80" cy="14" r="4.5" fill="#FFFFFF" filter="url(#' + p + 'g)"/>' +
      // head
      '<rect x="37" y="56" width="9" height="18" rx="4.5" fill="#8B6FD6"/><rect x="114" y="56" width="9" height="18" rx="4.5" fill="#8B6FD6"/>' +
      '<circle cx="80" cy="66" r="38" fill="url(#' + p + 'h)"/>' +
      '<rect x="49" y="49" width="62" height="38" rx="18" fill="url(#' + p + 'v)" stroke="#6D5BA8" stroke-width="2"/>' +
      '<path d="M56 55 Q66 51 76 52" stroke="#ffffff" stroke-opacity=".25" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      '<g class="o-eyes" filter="url(#' + p + 'g)"><ellipse class="o-eye" cx="68" cy="64" rx="5.6" ry="7" fill="#FFFFFF"/><ellipse class="o-eye" cx="92" cy="64" rx="5.6" ry="7" fill="#FFFFFF"/></g>' +
      '<path class="o-mouth line" d="' + MOUTH.rest[0] + '"/>' +
      '</g>' +
      // ring, front half (drawn over the body) + front moon
      '<g transform="rotate(-10 80 100)"><ellipse clip-path="url(#' + p + 'cf)" cx="80" cy="100" rx="66" ry="17" fill="none" stroke="url(#' + p + 'r)" stroke-width="7"/>' +
      '<circle class="o-moon-f" r="5" fill="#FFFFFF" filter="url(#' + p + 'g)"/></g>' +
      '</svg>';
  }
  function mountAvatar(container) {
    container.insertAdjacentHTML('beforeend', avatarSvg());
    var svg = container.lastElementChild;
    var a = { svg: svg, mouth: svg.querySelector('.o-mouth'), eyes: svg.querySelectorAll('.o-eye'), mb: svg.querySelector('.o-moon-b'), mf: svg.querySelector('.o-moon-f'), arm: svg.querySelector('.o-arm'), cur: 'rest' };
    avatars.push(a);
    placeMoon(a, 0.6);
    return a;
  }
  function placeMoon(a, th) {
    var x = 80 + 66 * Math.cos(th), y = 100 + 17 * Math.sin(th), front = Math.sin(th) >= 0;
    a.mf.setAttribute('cx', x); a.mf.setAttribute('cy', y); a.mb.setAttribute('cx', x); a.mb.setAttribute('cy', y);
    a.mf.style.display = front ? '' : 'none'; a.mb.style.display = front ? 'none' : '';
  }
  function setMouth(v) {
    avatars.forEach(function (a) {
      if (a.cur === v) return;
      a.cur = v;
      a.mouth.setAttribute('d', MOUTH[v][0]);
      a.mouth.setAttribute('class', 'o-mouth' + (MOUTH[v][1] ? ' line' : ''));
    });
  }
  var avState = 'idle', stateTimer = null;
  function setState(s, ms) {
    clearTimeout(stateTimer);
    avState = s;
    avatars.forEach(function (a) { a.svg.setAttribute('data-state', s); });
    if (ms) stateTimer = setTimeout(function () { setState(busy ? 'talking' : 'idle'); }, ms);
    if (RM) setMouth(s === 'talking' ? 'E' : 'rest');
  }
  function wave() {
    avatars.forEach(function (a) { a.svg.classList.remove('is-waving'); void a.svg.getBoundingClientRect(); a.svg.classList.add('is-waving'); });
    setTimeout(function () { avatars.forEach(function (a) { a.svg.classList.remove('is-waving'); }); }, 1900);
  }
  function visibleAvatar() {
    for (var i = avatars.length - 1; i >= 0; i--) { var r = avatars[i].svg.getBoundingClientRect(); if (r.width > 0) return avatars[i]; }
    return null;
  }

  // One animation loop: orbit, blinking, and lip-sync.
  var theta = 0.6, lastT = 0, nextBlink = 0, blinkUntil = 0, fakeQ = '', fakeNext = 0, lip = null, rafOn = false;
  var SPEED = { idle: 0.55, listening: 0.9, thinking: 3.2, talking: 1.1, pointing: 0.8 };
  function loop(t) {
    if (document.hidden) { rafOn = false; return; }
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0; lastT = t;
    if (!RM) {
      theta += dt * (SPEED[avState] || 0.6);
      avatars.forEach(function (a) { placeMoon(a, theta); });
      if (t > nextBlink) { blinkUntil = t + 130; nextBlink = t + 2600 + Math.random() * 3800; }
      var sy = t < blinkUntil ? 0.12 : 1;
      avatars.forEach(function (a) { for (var i = 0; i < a.eyes.length; i++) a.eyes[i].style.transform = sy === 1 ? '' : 'scaleY(' + sy + ')'; });
      // Mouth: voice timing data first, then audio loudness, then the text stream.
      if (lip) setMouth(lipViseme());
      else if (fakeQ.length) { if (t > fakeNext) { setMouth(viseme(fakeQ.charAt(0))); fakeQ = fakeQ.slice(1); fakeNext = t + 62; } }
      else if (avatars[0] && avatars[0].cur !== 'rest' && t > fakeNext) setMouth('rest');
    }
    requestAnimationFrame(loop);
  }
  function startLoop() { if (!rafOn && !document.hidden) { rafOn = true; lastT = 0; requestAnimationFrame(loop); } }
  document.addEventListener('visibilitychange', startLoop);

  /* ---------------- voice ---------------- */
  var actx = null, analyser = null, ampBuf = null, curSrc = null, speechQ = [], playing = false, voiceGen = 0;
  function audioReady() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      actx = new AC();
      analyser = actx.createAnalyser(); analyser.fftSize = 512; ampBuf = new Uint8Array(analyser.fftSize);
      analyser.connect(actx.destination);
    }
    // iPhone: play through the media channel, so the ring/silent switch doesn't mute Hermi.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (actx.state === 'suspended') actx.resume();
    // iPhone also needs a sound started during the tap itself to unlock later playback.
    try {
      var silent = actx.createBuffer(1, 1, 22050), src0 = actx.createBufferSource();
      src0.buffer = silent; src0.connect(actx.destination); src0.start(0);
    } catch (e) {}
    dbg('audio ready (' + actx.state + ')');
    return true;
  }
  function lipViseme() {
    var el = actx.currentTime - lip.t0, al = lip.al;
    if (al && al.chars && al.chars.length) {
      for (var i = lip.i || 0; i < al.chars.length; i++) {
        if (el < al.starts[i]) break;
        if (el < al.ends[i]) { lip.i = i; return viseme(al.chars[i]); }
      }
      return 'rest';
    }
    analyser.getByteTimeDomainData(ampBuf); // fallback: loudness
    var sum = 0; for (var j = 0; j < ampBuf.length; j++) { var v = (ampBuf[j] - 128) / 128; sum += v * v; }
    var rms = Math.sqrt(sum / ampBuf.length);
    return rms > 0.16 ? 'A' : rms > 0.09 ? 'E' : rms > 0.04 ? 'F' : 'rest';
  }
  function speak(text) {
    if (!S.voice || !text || !/[a-z0-9]/i.test(text)) return;
    var gen = voiceGen;
    var p = api('/tts', { text: text }).then(function (r) { dbg('voice status ' + r.status); return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
    speechQ.push({ p: p, gen: gen });
    if (!playing) playQueue();
  }
  function playQueue() {
    var item = speechQ.shift();
    if (!item) { playing = false; lip = null; if (!busy) { setState('idle'); listenNext(); } return; }
    playing = true; paintVoice();
    item.p.then(function (data) {
      if (item.gen !== voiceGen) return playQueue();
      var bin = atob(data.audio), buf = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      return new Promise(function (resolve) {
        actx.decodeAudioData(buf.buffer, function (audio) {
          if (item.gen !== voiceGen) return resolve();
          var src = actx.createBufferSource(); src.buffer = audio; src.connect(analyser);
          curSrc = src; fakeQ = '';
          lip = { t0: actx.currentTime + 0.02, al: data.alignment, i: 0 };
          setState('talking');
          src.onended = function () { curSrc = null; lip = null; resolve(); };
          src.start(lip.t0);
          dbg('playing ' + audio.duration.toFixed(1) + 's of speech (' + (data.provider || 'voice') + ', audio ' + actx.state + ')');
        }, function (e) { dbg('voice decode failed: ' + (e && e.message)); resolve(); });
      }).then(playQueue);
    }).catch(function (err) {
      dbg('voice error: ' + ((err && (err.error || err.message)) || err));
      if (err && /unavailable|configured/i.test(err.error || '')) { setVoice(false); note('Voice is unavailable right now, so I\'ll stick to text.'); }
      playQueue();
    });
  }
  function stopVoice() {
    voiceGen++; speechQ = []; lip = null;
    if (curSrc) { try { curSrc.onended = null; curSrc.stop(); } catch (e) {} curSrc = null; }
    playing = false;
  }
  function setVoice(on) {
    S.voice = !!on && audioReady(); save();
    if (!S.voice) { stopVoice(); endTalk(); }
    paintVoice();
  }

  /* ---------------- listening ---------------- */
  // talk: 'off' | 'listening' | 'hearing' (speech being turned into text) | 'paused' | 'waiting' (Hermi's turn)
  var talk = 'off', rec = null, micStream = null, micGen = 0, empties = 0;
  function canListen() { return !!(cfg.listen && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  function paintVoice() {
    if (!voiceBtn) return;
    var on = S.voice, live = talk !== 'off', label, icon = ICON.on;
    if (!on) label = 'Talk with me';
    else if (!live) label = 'Voice is on · tap to mute';
    else if (talk === 'listening') { label = 'Listening… tap when done'; icon = ICON.mic; }
    else if (talk === 'paused') { label = 'Tap to speak'; icon = ICON.mic; }
    else if (playing) label = 'Hermi is speaking · tap to reply';
    else label = 'One moment…';
    voiceBtn.innerHTML = icon + '<span>' + label + '</span>';
    voiceBtn.setAttribute('aria-pressed', String(on));
    voiceBtn.classList.toggle('is-listening', talk === 'listening');
    endBtn.hidden = !live;
  }
  function setTalk(t) { talk = t; paintVoice(); }
  function audioMode(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {} }
  function releaseMic() {
    if (micStream) micStream.getTracks().forEach(function (t) { t.stop(); });
    micStream = null;
    audioMode('playback');
  }
  // Drop the current recording without sending it.
  function cancelMic() {
    micGen++;
    if (rec) { rec.stopMeter(); try { rec.mr.stop(); } catch (e) {} rec = null; }
    releaseMic();
  }
  function endTalk() { cancelMic(); empties = 0; setTalk('off'); if (avState === 'listening') setState('idle'); }
  function pauseTalk() { cancelMic(); setTalk('paused'); if (avState === 'listening') setState('idle'); }
  function listenNext() { if (talk === 'waiting' && document.hidden && !busy && !playing) pauseTalk(); else if (talk === 'waiting' && S.voice && S.open && !busy && !playing) listen(); else paintVoice(); }

  function listen() {
    if (busy) return;
    stopVoice(); cancelMic();
    var gen = micGen;
    setTalk('waiting');
    audioMode('play-and-record');
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (stream) {
      if (gen !== micGen || !S.voice) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      micStream = stream;
      if (actx.state === 'suspended') actx.resume();
      var type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0];
      var mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {});
      var chunks = [], heard = false;
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = function () {
        if (gen !== micGen) return; // cancelled: the audio is discarded
        rec = null; releaseMic();
        hear(new Blob(chunks, { type: (mr.mimeType || type || 'audio/webm').split(';')[0] }), gen);
      };
      // End of turn: 1.3 s of quiet after speech. Gives up after 12 s with no speech; 45 s at most.
      var src = actx.createMediaStreamSource(stream), an = actx.createAnalyser(), data = new Uint8Array(1024);
      an.fftSize = 1024; src.connect(an);
      var t0 = Date.now(), quiet = t0, floor = 0.01, loud = 0;
      var meter = setInterval(function () {
        an.getByteTimeDomainData(data);
        var sum = 0; for (var i = 0; i < data.length; i++) { var v = (data[i] - 128) / 128; sum += v * v; }
        var rms = Math.sqrt(sum / data.length), now = Date.now();
        if (rms > Math.max(0.018, floor * 2.5)) { quiet = now; if (++loud >= 3) heard = true; }
        else { loud = 0; floor = Math.min(0.05, floor * 0.95 + rms * 0.05); }
        if (now - t0 > 45000 || (heard && now - quiet > 1300)) finish();
        else if (!heard && now - t0 > 12000) pauseTalk();
      }, 60);
      function stopMeter() { clearInterval(meter); try { src.disconnect(); } catch (e) {} }
      function finish() { stopMeter(); if (mr.state !== 'inactive') mr.stop(); }
      rec = { mr: mr, finish: finish, stopMeter: stopMeter };
      mr.start();
      setTalk('listening'); setState('listening');
      dbg('listening (' + (type || 'default') + ')');
    }).catch(function (e) {
      if (gen !== micGen) return;
      dbg('microphone error: ' + (e && e.name));
      endTalk(); track('mic_denied');
      note('I can\'t use your microphone. You can allow it in your browser settings, or type here and I\'ll answer out loud.');
    });
  }
  function hear(blob, gen) {
    setTalk('hearing'); setState('thinking');
    api('/stt', blob).then(function (r) { dbg('hearing status ' + r.status); return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j.text; }); })
      .then(function (text) {
        if (gen !== micGen) return;
        if (/[^\s.,!?…]/.test(text || '')) { empties = 0; talk = 'waiting'; send(text); return; }
        setState('idle');
        if (++empties > 1) { empties = 0; pauseTalk(); } else listen();
      }).catch(function (e) {
        if (gen !== micGen) return;
        dbg('hearing error: ' + (e && e.message));
        setState('idle'); pauseTalk();
        note('Sorry, I didn\'t catch that. Tap "Tap to speak" to try again, or type your message.');
      });
  }

  // Shown once per visit, before the browser asks for the microphone.
  function askMic() {
    var old = log.querySelector('.orbi-mic-ask'); if (old) old.remove();
    var box = el('div', { class: 'orbi-card orbi-mic-ask', role: 'group', 'aria-label': 'Before we talk' },
      '<h3>Before we talk</h3><p>I\'m an AI. When you tap Start talking, your microphone turns on and what you say is recorded and sent to our voice provider, ElevenLabs, to turn it into text. We don\'t keep the audio, but the written conversation may be saved. Please don\'t share health, financial or ID details. <a href="/privacy-policy#ai-agent" target="_blank" rel="noopener">Privacy Policy</a></p>');
    var acts = el('div', { class: 'orbi-actions' });
    var yes = el('button', { type: 'button', class: 'orbi-btn' }, ICON.mic + 'Start talking');
    var no = el('button', { type: 'button', class: 'orbi-btn ghost' }, 'I\'ll type instead');
    yes.addEventListener('click', function () { box.remove(); S.micOk = true; save(); startTalk(); });
    no.addEventListener('click', function () { box.remove(); input.focus(); });
    acts.appendChild(yes); acts.appendChild(no); box.appendChild(acts); log.appendChild(box);
    scrollDown(); yes.focus({ preventScroll: true });
  }
  // Entry point for every "Talk with me" button.
  function startTalk() {
    if (canListen() && !S.micOk) return askMic();
    setVoice(true); track('voice_on');
    if (!S.voice) return;
    if (canListen()) { track('mic_on'); setTalk('waiting'); }
    if (!busy) speakLatest(); // Hermi speaks first, then listens
    listenNext();
  }
  function tapVoice() {
    if (!S.voice) return startTalk();
    if (talk === 'off') { setVoice(false); track('voice_off'); return; }
    audioReady();
    if (talk === 'listening') { if (rec) rec.finish(); }
    else if (talk === 'paused' || (talk === 'waiting' && playing && !busy)) listen();
  }

  // Feed finished sentences to the voice as the reply streams in.
  function feedSpeech(msg, final) {
    if (!S.voice) { msg.spoken = msg.content.length; return; }
    var from = msg.spoken || 0, txt = msg.content, end = -1;
    if (final) end = txt.length;
    else { var re = /[.!?](?=\s)|\n/g, m; re.lastIndex = from; while ((m = re.exec(txt))) end = m.index + 1; }
    if (end > from) { speak(txt.slice(from, end).trim()); msg.spoken = end; }
  }

  /* ---------------- network ---------------- */
  function api(path, body, retried) {
    var isBlob = body instanceof Blob; // recorded speech; everything else is JSON
    return ensureSession().then(function (token) {
      return fetch(API + path, { method: 'POST', headers: { 'Content-Type': isBlob ? body.type : 'application/json', Authorization: 'Bearer ' + token }, body: isBlob ? body : JSON.stringify(body) });
    }).then(function (r) {
      if (r.status === 401 && !retried) { clearSession(); return api(path, body, true); }
      return r;
    });
  }
  var sessionP = null;
  function ensureSession() {
    var t = memToken || getSession();
    if (t) return Promise.resolve(t);
    if (sessionP) return sessionP;
    sessionP = turnstileToken().then(function (ts) {
      return fetch(API + '/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ turnstileToken: ts, page: location.pathname }) });
    }).then(function (r) { dbg('session status ' + r.status); return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'session'); setSession(j.token, j.expiresIn); return j.token; }); })
      .finally(function () { sessionP = null; });
    return sessionP;
  }
  var tsLoad = null;
  function turnstileToken() {
    if (!cfg.turnstileSiteKey) return Promise.resolve(null);
    if (!tsLoad) tsLoad = new Promise(function (res, rej) {
      if (window.turnstile) return res();
      var s = el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: '', defer: '' });
      s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
    return tsLoad.then(function () {
      return new Promise(function (res, rej) {
        tsBox.hidden = false;
        dbg('Turnstile check started');
        var id = window.turnstile.render(tsBox, {
          sitekey: cfg.turnstileSiteKey, action: 'orbi', appearance: 'interaction-only', size: 'flexible',
          callback: function (tok) { res(tok); setTimeout(function () { try { window.turnstile.remove(id); } catch (e) {} tsBox.hidden = true; }, 0); },
          'error-callback': function (code) { dbg('Turnstile error ' + code); rej(new Error('The security check failed (' + code + '). Please refresh and try again.')); }
        });
      });
    });
  }
  function track(name, detail) {
    var t = memToken || getSession();
    if (!t) return;
    try { fetch(API + '/event', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ name: name, detail: detail || null }) }); } catch (e) {}
  }

  /* ---------------- conversation ---------------- */
  function history() {
    return S.messages.filter(function (m) { return (m.role === 'user' || m.role === 'assistant') && m.content && !m.err; })
      .map(function (m) { return { role: m.role, content: m.content }; });
  }
  function context() {
    return { page: location.pathname, vertical: S.vertical || pageVertical, tier: S.tier, leadSubmitted: S.leadSubmitted, voice: S.voice };
  }
  function greet() {
    var vName = pageVertical && pageVertical !== 'other' && (GREET_NAME[pageVertical] || cfg.verticals[pageVertical]);
    var text = vName
      ? 'Hi, I\'m Hermi, the Digital Masterminds AI guide. Looks like you\'re exploring our ' + vName + ' agents. Is that your world, or do you run a different kind of business?'
      : 'Hi, I\'m Hermi, the Digital Masterminds AI guide. I can show you which services and agents fit your business, give you a ballpark, and set up a call. What kind of business do you run?';
    var m = { role: 'assistant', content: text, cards: [{ type: 'chips' }] };
    S.messages.push(m); save();
    renderMsg(m);
    wave();
    if (S.voice) speak(text);
  }

  function send(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    if (S.voice) audioReady();
    stopVoice();
    if (talk !== 'off') { cancelMic(); setTalk('waiting'); } // typing mid-conversation takes over from the microphone
    var ask = log.querySelector('.orbi-mic-ask'); if (ask) ask.remove();
    S.messages.forEach(function (m) { if (m.cards) m.cards = m.cards.filter(function (c) { return c.type !== 'chips'; }); });
    var chips = log.querySelectorAll('.orbi-chips'); for (var i = 0; i < chips.length; i++) chips[i].remove();
    var u = { role: 'user', content: text.slice(0, 1500) };
    S.messages.push(u); renderMsg(u);
    var b = { role: 'assistant', raw: '', content: '', cards: [], applied: 0, spoken: 0 };
    S.messages.push(b); save();
    busy = true; sendBtn.disabled = true; log.setAttribute('aria-busy', 'true');
    setState('thinking');
    var node = renderMsg(b);

    var hist = history();
    api('/chat', { messages: hist, context: context() }).then(function (r) {
      dbg('chat status ' + r.status);
      if (!r.ok || !r.body) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || 'chat'); });
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = '';
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) return;
          buf += dec.decode(res.value, { stream: true });
          var parts = buf.split('\n\n'); buf = parts.pop();
          parts.forEach(function (p) {
            var line = p.replace(/^data: /, ''); if (!line) return;
            var ev; try { ev = JSON.parse(line); } catch (e) { return; }
            if (ev.type === 'text') { b.raw += ev.text; update(b, node, false); }
            else if (ev.type === 'error') { b.error = ev.message; dbg('server error code: ' + (ev.code || 'none')); }
          });
          return pump();
        });
      }
      return pump();
    }).catch(function (e) {
      b.error = e && e.message && e.message !== 'chat' && e.message !== 'Failed to fetch' ? e.message : 'Sorry, I can\'t reach my brain right now. Please try again, or email info@dmmkt.tech.';
    }).then(function () {
      // An error with no reply text: show the error itself (update() would otherwise blank it).
      if (b.error && !(b.raw || '').trim()) b.raw = b.error;
      update(b, node, true);
      if (b.error && b.content === b.error.trim()) { b.err = true; node.querySelector('.orbi-msg').classList.add('err'); }
      if (b.error) dbg('chat error: ' + b.error);
      delete b.raw; delete b.applied; delete b.spoken;
      busy = false; sendBtn.disabled = false; log.removeAttribute('aria-busy');
      if (!playing && avState !== 'pointing') setState('idle');
      save();
      listenNext();
    });
  }

  function update(msg, node, final) {
    var p = parse(msg.raw || '', final);
    for (var i = msg.applied || 0; i < p.tags.length; i++) applyTag(p.tags[i], msg, node);
    msg.applied = p.tags.length;
    var before = msg.content.length;
    msg.content = noPhones(p.text);
    if (msg.content.length > before && !S.voice && !RM) fakeQ = (fakeQ + msg.content.slice(before)).slice(-240);
    if (msg.content && avState === 'thinking') setState('talking');
    var bubble = node.querySelector('.orbi-msg');
    bubble.classList.toggle('err', !!msg.err);
    bubble.innerHTML = msg.content ? md(msg.content) : (final ? md('…') : '<span class="orbi-typing" aria-label="Hermi is typing"><i></i><i></i><i></i></span>');
    feedSpeech(msg, final);
    scrollDown();
  }

  function applyTag(tag, msg, node) {
    var add = function (card) { msg.cards.push(card); node.appendChild(renderCard(card, msg)); };
    switch (tag.name) {
      case 'wave': wave(); break;
      case 'vertical': if (tag.arg && cfg.verticals[tag.arg]) { S.vertical = tag.arg; save(); } break;
      case 'estimate':
        if (tag.arg && cfg.tiers[tag.arg]) { S.tier = tag.arg; add({ type: 'estimate', tier: tag.arg, vertical: S.vertical || pageVertical }); track('estimate_shown', { tier: tag.arg, vertical: S.vertical }); }
        break;
      case 'point':
        if (tag.arg === 'calculator') {
          pointAt(calcTarget());
          if (!msg.cards.some(function (c) { return c.type === 'estimate' || c.type === 'calc'; })) add({ type: 'calc' });
        }
        break;
      case 'lead-form':
        if (!S.leadSubmitted && !msg.cards.some(function (c) { return c.type === 'lead'; })) { add({ type: 'lead' }); track('lead_form_shown'); }
        break;
      case 'book': S.wantsCall = true; if (!msg.cards.some(function (c) { return c.type === 'book'; })) add({ type: 'book' }); break;
      case 'call': if (!msg.cards.some(function (c) { return c.type === 'call'; })) add({ type: 'call' }); break;
    }
  }

  /* ---------------- pointing at the page ---------------- */
  function calcTarget() {
    var sel = ['[data-orbi-target="calculator"]', 'a[href*="customer-calculator"]', 'a[href$="#pricing"]', '#pricing'];
    for (var i = 0; i < sel.length; i++) {
      var list = document.querySelectorAll(sel[i]);
      for (var j = 0; j < list.length; j++) if (!root.contains(list[j]) && list[j].getClientRects().length) return list[j];
    }
    return null;
  }
  function pointAt(target) {
    var a = visibleAvatar();
    if (!target || !a || window.innerWidth <= 600) { setState('pointing', 1600); return; }
    target.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
    setTimeout(function () {
      var ar = a.svg.getBoundingClientRect(), tr = target.getBoundingClientRect();
      var ang = Math.atan2((tr.top + tr.height / 2) - (ar.top + ar.height * 0.7), (tr.left + tr.width / 2) - (ar.left + ar.width / 2)) * 180 / Math.PI;
      avatars.forEach(function (x) { x.arm.style.setProperty('--o-point', ang.toFixed(1) + 'deg'); });
      target.classList.add('orbi-spotlight');
      setTimeout(function () { target.classList.remove('orbi-spotlight'); }, 3800);
      setState('pointing', 2800);
    }, RM ? 0 : 450);
  }

  /* ---------------- rendering ---------------- */
  var ICON = {
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    shrink: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };

  function renderMsg(m) {
    var wrap = el('div', { class: 'orbi-row' });
    wrap.style.display = 'contents';
    var b = el('div', { class: 'orbi-msg ' + (m.role === 'user' ? 'user' : 'bot') + (m.err ? ' err' : '') });
    if (m.role === 'user') b.textContent = m.content;
    else b.innerHTML = m.content ? md(m.content) : '<span class="orbi-typing" aria-label="Hermi is typing"><i></i><i></i><i></i></span>';
    wrap.appendChild(b);
    (m.cards || []).forEach(function (c) { wrap.appendChild(renderCard(c, m)); });
    log.appendChild(wrap);
    scrollDown();
    return wrap;
  }
  function note(text) { renderMsg({ role: 'assistant', content: text, err: true }); }
  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function linkBtn(label, href, cls, evName) {
    var a = el('a', { class: 'orbi-btn' + (cls ? ' ' + cls : ''), href: href }, esc(label));
    if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
    if (evName) a.addEventListener('click', function () { track(evName); });
    return a;
  }

  function renderCard(c, msg) {
    var box;
    if (c.type === 'chips') {
      box = el('div', { class: 'orbi-chips', role: 'group', 'aria-label': 'Pick your industry' });
      CHIPS.forEach(function (ch) {
        var b = el('button', { type: 'button', class: 'orbi-chip' }, esc(ch[1]));
        b.addEventListener('click', function () { if (ch[0] !== 'other') S.vertical = ch[0]; send(ch[2]); });
        box.appendChild(b);
      });
      return box;
    }
    box = el('div', { class: 'orbi-card' });
    if (c.type === 'estimate') {
      var t = cfg.tiers[c.tier], v = c.vertical || S.vertical || pageVertical, f = (cfg.niche && cfg.niche[v]) || 1;
      var own = cfg.aiRates && cfg.aiRates[v] && cfg.aiRates[v][c.tier]; // industries with their own AI-agent prices
      var priced = function (k) { return own ? [own[k], own[k] + t.dm[k]] : t[k]; };
      var adj = function (r) { return r.map(function (n) { return Math.round(n * f); }); };
      box.innerHTML = '<p class="orbi-k">Starting price point' + (v && cfg.verticals[v] && v !== 'other' ? ' · ' + esc(cfg.verticals[v]) : '') + '</p><h3>' + esc(t.name) + ' <span style="font-weight:500;color:#544C68">· ' + esc(t.tagline) + '</span></h3>' +
        '<p class="orbi-price">' + range(adj(priced('monthly'))) + ' <small>/ month</small></p>' +
        '<p style="margin:0;font-size:13.5px;color:#3B3450">AI agents only at the low end, with digital marketing at the high end. One-time setup ' + range(adj(priced('setup'))) + '. Up to ' + t.conversations.toLocaleString('en-US') + ' agent conversations a month.</p>' +
        '<ul>' + ((own && own.includes) || t.includes).slice(0, 4).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        '<p class="orbi-fine">Starting points, not a quote. Your plan is tailored to your needs after your DMM Diagnosis. Ad spend is separate.</p>';
      var act = el('div', { class: 'orbi-actions' });
      act.appendChild(linkBtn('Open the calculator', CALC_URL, '', 'calculator_click'));
      act.appendChild(linkBtn('Book a discovery call', bookingUrl(), 'ghost', 'book_click'));
      box.appendChild(act);
    } else if (c.type === 'calc') {
      box.innerHTML = '<p class="orbi-k">Investment calculator</p><h3>Model setup, retainer, ad spend and return for your industry.</h3>';
      var a2 = el('div', { class: 'orbi-actions' }); a2.appendChild(linkBtn('Open the calculator', CALC_URL, '', 'calculator_click')); box.appendChild(a2);
    } else if (c.type === 'book') {
      box.innerHTML = '<p class="orbi-k">Discovery call</p><h3>Pick a time that works. It starts your DMM Diagnosis.</h3>';
      var a3 = el('div', { class: 'orbi-actions' }); a3.appendChild(linkBtn('Book a discovery call', bookingUrl(), '', 'book_click'));
      if (!S.leadSubmitted) { var lb = el('button', { type: 'button', class: 'orbi-btn ghost' }, 'Leave my details instead'); lb.addEventListener('click', function () { box.replaceWith(renderCard({ type: 'lead' }, msg)); msg.cards.push({ type: 'lead' }); save(); }); a3.appendChild(lb); }
      box.appendChild(a3);
    } else if (c.type === 'call') {
      box.innerHTML = '<p class="orbi-k">Talk to the team</p><h3>Call us during business hours, or email info@dmmkt.tech.</h3>';
      var a4 = el('div', { class: 'orbi-actions' }); a4.appendChild(linkBtn('Call us', telHref(), '', 'call_click')); box.appendChild(a4);
    } else if (c.type === 'lead') {
      if (S.leadSubmitted) return renderCard({ type: 'lead-done' }, msg);
      box.appendChild(leadForm(c, msg, box));
    } else if (c.type === 'lead-done') {
      box.innerHTML = '<p class="orbi-k">Details received</p><h3>Thanks' + (S.lead && S.lead.firstname ? ', ' + esc(S.lead.firstname) : '') + '. The team will be in touch.</h3>';
      var a5 = el('div', { class: 'orbi-actions' }); a5.appendChild(linkBtn('Book your discovery call', bookingUrl(), '', 'book_click')); box.appendChild(a5);
    }
    return box;
  }

  function leadForm(c, msg, box) {
    var f = el('form', { class: 'orbi-form', novalidate: '' });
    var L = S.lead || {};
    f.innerHTML =
      '<p class="orbi-k" style="grid-column:1/-1;margin:0">Leave your details</p>' +
      '<label>First name<input type="text" name="firstname" autocomplete="given-name" required maxlength="80" value="' + esc(L.firstname || '') + '"></label>' +
      '<label>Last name<input type="text" name="lastname" autocomplete="family-name" maxlength="80" value="' + esc(L.lastname || '') + '"></label>' +
      '<label class="full">Work email<input type="email" name="email" autocomplete="email" required maxlength="160" value="' + esc(L.email || '') + '"></label>' +
      '<label class="full">Company name<input type="text" name="company" autocomplete="organization" required maxlength="160" value="' + esc(L.company || '') + '"></label>' +
      '<div class="orbi-hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="orbi-consent"><input type="checkbox" name="consent" required><span>I agree that Digital Masterminds may save this conversation and contact me about my inquiry. See our <a href="/privacy-policy" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>' +
      '<p class="orbi-form-msg" role="alert"></p>' +
      '<button type="submit" class="orbi-btn">Send my details</button>';
    var msgEl = f.querySelector('.orbi-form-msg');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = function (n) { return (f.elements[n].value || '').trim(); };
      var lead = { firstname: v('firstname'), lastname: v('lastname'), email: v('email'), company: v('company') };
      if (!lead.firstname || !lead.company) { msgEl.textContent = 'Please add your first name and company name.'; return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) { msgEl.textContent = 'Please enter a valid email address.'; return; }
      if (!f.elements.consent.checked) { msgEl.textContent = 'Please tick the box so we can save your details.'; return; }
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending…'; msgEl.textContent = '';
      api('/lead', {
        firstname: lead.firstname, lastname: lead.lastname, email: lead.email, company: lead.company, consent: true, website: v('website'),
        messages: history(), vertical: S.vertical || pageVertical, tier: S.tier, page: location.pathname, attribution: attribution(), wantsCall: S.wantsCall
      }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'lead'); return j; }); })
        .then(function () {
          S.lead = lead; S.leadSubmitted = true;
          msg.cards = msg.cards.map(function (x) { return x.type === 'lead' ? { type: 'lead-done' } : x; });
          save();
          box.replaceWith(renderCard({ type: 'lead-done' }, msg));
          send('I\'ve sent my details.');
        })
        .catch(function (err) { btn.disabled = false; btn.textContent = 'Send my details'; msgEl.textContent = err.message && err.message !== 'lead' ? err.message : 'Something went wrong. Please try again, or email info@dmmkt.tech.'; });
    });
    return f;
  }

  /* ---------------- shell ---------------- */
  function build() {
    var css = el('link', { rel: 'stylesheet', href: CSS_URL });
    document.head.appendChild(css);

    root = el('div', { id: 'orbi-root' });
    root.hidden = true;
    var shown = false;
    function show(how) { if (shown) return; shown = true; root.hidden = false; dbg('Hermi visible (' + how + ')'); }
    css.onload = function () { show('styles loaded'); };
    css.onerror = function () { dbg('styles failed to load: ' + CSS_URL); };
    // Some browsers skip onload for a cached stylesheet; show Hermi once the styles apply.
    var tries = 0, poll = setInterval(function () {
      tries++;
      var ready = getComputedStyle(root).position === 'fixed';
      if (ready) { clearInterval(poll); show('styles applied'); }
      else if (tries > 40) { clearInterval(poll); dbg('styles never applied'); }
    }, 250);
    var launch = el('button', { type: 'button', class: 'orbi-launch', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, '<span class="orbi-launch-label">Chat with Hermi, the Digital Masterminds AI guide</span>');
    mountAvatar(launch);
    root.appendChild(launch);

    panel = el('div', { class: 'orbi-panel', role: 'dialog', 'aria-label': 'Chat with Hermi', hidden: '' });
    panel.innerHTML =
      '<div class="orbi-head"><div class="orbi-head-av"></div><div class="orbi-title"><p class="orbi-name">Hermi</p><p class="orbi-status">Digital Masterminds AI guide</p></div>' +
      '<div class="orbi-tools">' +
      '<button type="button" class="orbi-icon orbi-expand" aria-label="Expand chat">' + ICON.expand + '</button>' +
      '<button type="button" class="orbi-icon orbi-close" aria-label="Close chat">' + ICON.close + '</button></div>' +
      (cfg.voice ? '<div class="orbi-talk"><button type="button" class="orbi-btn orbi-voice" aria-pressed="false"></button><button type="button" class="orbi-btn ghost orbi-end" hidden>End</button></div>' : '') + '</div>' +
      '<div class="orbi-stage"></div>' +
      '<div class="orbi-log" role="log" aria-live="polite" aria-relevant="additions"></div>' +
      '<div class="orbi-ts" hidden></div>' +
      '<form class="orbi-compose"><label class="orbi-launch-label" for="orbi-in">Message Hermi</label><textarea id="orbi-in" rows="1" maxlength="1500" placeholder="Message Hermi…"></textarea>' +
      '<button type="submit" class="orbi-send" aria-label="Send">' + ICON.send + '</button></form>' +
      '<p class="orbi-foot">Hermi is an AI and can make mistakes. Chats are stored as described in our <a href="/privacy-policy">Privacy Policy</a>.</p>';
    root.appendChild(panel);
    document.body.appendChild(root);

    mountAvatar(panel.querySelector('.orbi-head-av'));
    mountAvatar(panel.querySelector('.orbi-stage'));
    log = panel.querySelector('.orbi-log');
    input = panel.querySelector('textarea');
    sendBtn = panel.querySelector('.orbi-send');
    tsBox = panel.querySelector('.orbi-ts');
    voiceBtn = panel.querySelector('.orbi-voice');
    endBtn = panel.querySelector('.orbi-end');

    launch.addEventListener('click', function () { open(true); });
    panel.querySelector('.orbi-close').addEventListener('click', function () { close(); launch.focus(); });
    panel.querySelector('.orbi-expand').addEventListener('click', function () { setExpanded(!S.expanded); track('expand'); });
    if (voiceBtn) {
      voiceBtn.addEventListener('click', tapVoice);
      endBtn.addEventListener('click', function () { setVoice(false); track('voice_off'); voiceBtn.focus(); });
    }
    // Never keep the microphone open in a tab the visitor has left.
    document.addEventListener('visibilitychange', function () { if (document.hidden && (talk === 'listening' || talk === 'waiting') && !playing) pauseTalk(); });
    panel.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); var t = input.value; input.value = ''; autosize(); send(t); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); panel.querySelector('form').requestSubmit ? panel.querySelector('form').requestSubmit() : panel.querySelector('.orbi-send').click(); } });
    input.addEventListener('input', function () { autosize(); if (!busy && !playing) setState(input.value ? 'listening' : 'idle'); });
    input.addEventListener('blur', function () { if (avState === 'listening') setState('idle'); });
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) { close(); launch.focus(); } });

    setVoice(false); // voice always starts off on a new page: browsers need a tap before audio
    setExpanded(S.expanded);
    watchCookieBanner();
    startLoop();
    if (S.open) open(false);
    else scheduleNudge();
  }

  // Read the latest reply aloud so the visitor hears Hermi straight away.
  function speakLatest() {
    for (var i = S.messages.length - 1; i >= 0; i--) { var m = S.messages[i]; if (m.role === 'assistant' && m.content && !m.err) { speak(m.content); break; } }
  }
  // "Talk with me" in the pop-up: open the chat, then start the conversation.
  function openTalking() { open(true, true); startTalk(); }
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; }
  function setExpanded(on) {
    S.expanded = !!on; save();
    root.classList.toggle('is-expanded', S.expanded);
    var b = panel.querySelector('.orbi-expand');
    b.innerHTML = S.expanded ? ICON.shrink : ICON.expand;
    b.setAttribute('aria-label', S.expanded ? 'Make chat smaller' : 'Expand chat');
  }

  function open(user, talking) {
    var nudge = root.querySelector('.orbi-nudge'); if (nudge) nudge.remove();
    S.open = true; S.nudged = true; save();
    root.classList.add('is-open');
    root.querySelector('.orbi-launch').hidden = true;
    root.querySelector('.orbi-launch').setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    if (!log.childNodes.length) {
      S.messages.forEach(function (m) { if (m.raw != null) { m.content = parse(m.raw, true).text; delete m.raw; } if (m.content || (m.cards && m.cards.length)) renderMsg(m); });
      if (!S.messages.length) greet();
    }
    ensureSession().then(function () { track('open', { page: location.pathname }); }).catch(function () {});
    if (user && !talking) setTimeout(function () { input.focus(); }, 50);
  }
  function close() {
    S.open = false; save();
    stopVoice();
    if (talk !== 'off') pauseTalk();
    root.classList.remove('is-open');
    panel.hidden = true;
    var l = root.querySelector('.orbi-launch'); l.hidden = false; l.setAttribute('aria-expanded', 'false');
    track('close');
  }

  function scheduleNudge() {
    if (S.nudged) return;
    var auto = cfg.autoOpenVerticalPages && pageVertical && window.innerWidth > 900;
    setTimeout(function () {
      if (S.open || S.nudged) return;
      if (auto) return open(false);
      var vName = pageVertical && pageVertical !== 'other' && GREET_NAME[pageVertical];
      var text = vName ? 'Running ' + (/^[aeiou]/i.test(vName) ? 'an ' : 'a ') + vName + (/firm$/.test(vName) ? '' : ' business') + '? I can show you which agents fit.' : 'Hi, I\'m Hermi. Want a quick read on what fits your business?';
      var n = el('div', { class: 'orbi-nudge' });
      var b = el('button', { type: 'button', class: 'orbi-nudge-open' }, esc(text));
      var x = el('button', { type: 'button', class: 'orbi-nudge-x', 'aria-label': 'Dismiss' }, '&times;');
      b.addEventListener('click', function () { open(true); });
      x.addEventListener('click', function () { n.remove(); S.nudged = true; save(); });
      var acts = el('div', { class: 'orbi-nudge-acts' });
      var chat = el('button', { type: 'button', class: 'orbi-btn ghost' }, 'Chat with me');
      chat.addEventListener('click', function () { open(true); });
      acts.appendChild(chat);
      if (cfg.voice) {
        var talk = el('button', { type: 'button', class: 'orbi-btn orbi-nudge-talk' }, ICON.on + 'Talk with me');
        talk.addEventListener('click', openTalking);
        acts.appendChild(talk);
      }
      n.appendChild(b); n.appendChild(acts); n.appendChild(x);
      root.appendChild(n);
      wave();
    }, auto ? 7000 : 5000);
  }

  // Keep Hermi above the cookie banner while it is showing.
  function watchCookieBanner() {
    function upd() {
      var b = document.getElementById('dmm-cc');
      var h = b && !b.hidden ? b.getBoundingClientRect().height : 0;
      root.style.setProperty('--o-lift', Math.round(h) + 'px');
    }
    upd();
    if (!('MutationObserver' in window)) return;
    var mo = new MutationObserver(upd);
    mo.observe(document.body, { childList: true });
    var tries = 0, t = setInterval(function () {
      var b = document.getElementById('dmm-cc');
      if (b) { new MutationObserver(upd).observe(b, { attributes: true, attributeFilter: ['hidden'] }); upd(); clearInterval(t); }
      if (++tries > 20) clearInterval(t);
    }, 500);
    window.addEventListener('resize', upd);
  }

  /* ---------------- boot ---------------- */
  // Diagnostics: add ?orbi-debug to the address to see each startup step on screen.
  var DEBUG = /[?&]orbi-debug/.test(location.search), dbgBox = null;
  function dbg(msg) {
    if (!DEBUG) return;
    try {
      if (!dbgBox) {
        dbgBox = document.createElement('div');
        dbgBox.setAttribute('style', 'position:fixed;left:8px;top:8px;right:8px;z-index:2147483647;max-height:45vh;overflow:auto;background:#111;color:#9f9;font:12px/1.4 monospace;padding:8px 10px;border-radius:8px;white-space:pre-wrap;opacity:.94');
        document.body.appendChild(dbgBox);
      }
      dbgBox.textContent += (dbgBox.textContent ? '\n' : '') + new Date().toISOString().slice(11, 19) + ' ' + msg;
    } catch (e) {}
  }
  if (DEBUG) {
    window.addEventListener('error', function (e) { dbg('ERROR: ' + (e.message || e) + (e.lineno ? ' (line ' + e.lineno + ')' : '')); });
    window.addEventListener('unhandledrejection', function (e) { dbg('PROMISE ERROR: ' + (e.reason && (e.reason.message || e.reason))); });
    dbg('orbi.js running · ' + navigator.userAgent);
  }

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    dbg('fetching ' + API + '/config');
    fetch(API + '/config', { credentials: 'same-origin' })
      .then(function (r) { dbg('config status ' + r.status); if (!r.ok) throw new Error('config ' + r.status); return r.json(); })
      .then(function (c) {
        cfg = c;
        try { build(); dbg('widget built; waiting for styles'); }
        catch (e) { dbg('BUILD ERROR: ' + (e && e.message) + (e && e.stack ? '\n' + e.stack.split('\n').slice(0, 3).join('\n') : '')); }
      })
      .catch(function (e) { dbg('stopped: ' + (e && e.message)); /* Worker not reachable: stay hidden */ });
  }
  function idle() {
    dbg('page loaded; starting');
    // Start when the browser is idle, but never wait on that alone: some Safari versions
    // never fire the idle callback, so a short timer starts Hermi regardless.
    if (window.requestIdleCallback) {
      try { window.requestIdleCallback(function () { dbg('idle callback fired'); boot(); }, { timeout: 2500 }); } catch (e) {}
    }
    setTimeout(function () { if (!booted) { dbg('starting on timer'); boot(); } }, 1500);
  }
  if (document.readyState === 'complete') idle();
  else {
    window.addEventListener('load', idle);
    setTimeout(function () { if (!booted) { dbg('load event slow; starting anyway'); boot(); } }, 8000);
  }
})();
