/* DMM full-site menu: glossy dark overlay opened by an animated hamburger, desktop and mobile.
   Builds itself from the page's own header links, so translated pages get translated menus. */
(function () {
  var old = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');
  if (!old || !links || document.getElementById('sm-panel')) return;
  var lang = (document.documentElement.lang || 'en').slice(0, 2);
  var L = {
    en: { open: 'Open menu', close: 'Close menu', menu: 'Menu', more: 'Explore', all: 'Digital Masterminds' },
    es: { open: 'Abrir menú', close: 'Cerrar menú', menu: 'Menú', more: 'Explorar', all: 'Digital Masterminds' },
    fr: { open: 'Ouvrir le menu', close: 'Fermer le menu', menu: 'Menu', more: 'Explorer', all: 'Digital Masterminds' }
  }[lang] || null;
  L = L || { open: 'Open menu', close: 'Close menu', menu: 'Menu', more: 'Explore', all: 'Digital Masterminds' };

  var css = '' +
    '@media (min-width:901px){.nav-toggle.sm-btn{display:none!important}#sm-panel{display:none!important}}.nav-toggle.sm-btn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin-left:10px;padding:0;border-radius:14px;cursor:pointer;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.02)),#14121B;border:1px solid rgba(201,182,245,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 6px 18px rgba(0,0,0,.35);transition:box-shadow .25s,border-color .25s;position:relative;z-index:1002}' +
    '.sm-btn:hover{border-color:rgba(201,182,245,.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 0 22px -4px rgba(139,92,246,.8)}' +
    '.sm-btn i{position:absolute;left:12px;right:12px;height:2px;border-radius:2px;background:linear-gradient(90deg,#fff,#C9B6F5);transition:transform .45s cubic-bezier(.7,0,.2,1),opacity .25s,width .3s,top .45s cubic-bezier(.7,0,.2,1)}' +
    '.sm-btn i:nth-child(1){top:15px}.sm-btn i:nth-child(2){top:21px;right:18px}.sm-btn i:nth-child(3){top:27px}' +
    '.sm-btn:hover i:nth-child(2){right:12px}' +
    'html.sm-open .sm-btn i:nth-child(1){top:21px;transform:rotate(45deg)}html.sm-open .sm-btn i:nth-child(2){opacity:0;transform:translateX(-8px)}html.sm-open .sm-btn i:nth-child(3){top:21px;transform:rotate(-45deg)}' +
    '#navLinks.open{display:none!important}' +
    '#sm-panel{position:fixed;inset:0;z-index:1001;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;color:#F2EEFB;' +
      'background:radial-gradient(70% 60% at 100% 0%,rgba(139,92,246,.30),rgba(139,92,246,0) 60%),radial-gradient(60% 50% at 0% 100%,rgba(217,70,239,.16),rgba(217,70,239,0) 60%),linear-gradient(160deg,#15121F 0%,#09080D 100%);' +
      'clip-path:circle(0 at calc(100% - 48px) 44px);visibility:hidden;transition:clip-path .7s cubic-bezier(.7,0,.2,1),visibility 0s linear .7s}' +
    'html.sm-open #sm-panel{clip-path:circle(150% at calc(100% - 48px) 44px);visibility:visible;transition:clip-path .8s cubic-bezier(.7,0,.2,1),visibility 0s}' +
    'html.sm-open{overflow:hidden}' +
    '#sm-panel::before{content:"";position:fixed;inset:0;pointer-events:none;background-image:radial-gradient(rgba(201,182,245,.16) 1px,transparent 1px);background-size:26px 26px;-webkit-mask-image:radial-gradient(80% 70% at 70% 30%,#000,transparent);mask-image:radial-gradient(80% 70% at 70% 30%,#000,transparent)}' +
    '.sm-top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:22px clamp(20px,5vw,64px);min-height:88px}' +
    '.sm-top .sm-logo img{height:44px;width:auto;display:block}.sm-x{position:relative;flex:none}.sm-x i:nth-child(1){top:21px!important;transform:rotate(45deg)}.sm-x i:nth-child(2){opacity:0}.sm-x i:nth-child(3){top:21px!important;transform:rotate(-45deg)}@media (max-width:900px){.sm-top .sm-logo img{height:36px}.sm-x i:nth-child(1),.sm-x i:nth-child(3){top:19px!important}}' +
    '.sm-eyebrow{font:700 11px/1 Inter,system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#A78BFA}' +
    '.sm-grid{position:relative;flex:1;display:grid;grid-template-columns:1.25fr 1fr 1fr 1fr;gap:clamp(20px,3vw,48px);padding:24px clamp(20px,5vw,64px) 32px;align-content:start}' +
    '.sm-col h3{margin:0 0 16px;font:700 11px/1 Inter,system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#A78BFA;display:flex;align-items:center;gap:10px}' +
    '.sm-col h3::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(167,139,250,.5),transparent)}' +
    '.sm-col h3 a{color:inherit;text-decoration:none}' +
    '.sm-col a.sm-l{display:block;position:relative;padding:9px 12px 9px 14px;margin:0 0 2px -14px;border-radius:12px;color:#F2EEFB;text-decoration:none;font:500 16px/1.3 Inter,system-ui,sans-serif;transition:background .2s,transform .25s,color .2s}' +
    '.sm-col a.sm-l small{display:block;margin-top:3px;font-size:12.5px;color:#A9A2BD;font-weight:400}' +
    '.sm-col a.sm-l::before{content:"";position:absolute;left:3px;top:12px;bottom:12px;width:3px;border-radius:3px;background:linear-gradient(180deg,#C9B6F5,#8B5CF6);opacity:0;transform:scaleY(.4);transition:opacity .2s,transform .25s}' +
    '.sm-col a.sm-l:hover,.sm-col a.sm-l:focus-visible{background:linear-gradient(135deg,rgba(139,92,246,.22),rgba(217,70,239,.06));transform:translateX(4px)}' +
    '.sm-col a.sm-l:hover::before,.sm-col a.sm-l:focus-visible::before{opacity:1;transform:scaleY(1)}' +
    '.sm-col a.sm-l[aria-current="page"]{color:#fff;background:rgba(139,92,246,.18)}' +
    '.sm-big a.sm-l{font:600 clamp(26px,3.2vw,40px)/1.1 Poppins,Inter,system-ui,sans-serif;letter-spacing:-.01em;padding:10px 14px;background:linear-gradient(90deg,#fff 0%,#fff 45%,#C9B6F5 100%);-webkit-background-clip:text;background-clip:text;color:transparent}' +
    '.sm-big a.sm-l:hover{background:linear-gradient(90deg,#fff,#D8B4FE);-webkit-background-clip:text;background-clip:text;color:transparent;transform:translateX(8px)}' +
    '.sm-big a.sm-l::before{top:16px;bottom:16px}' +
    '.sm-foot{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:14px 20px;padding:20px clamp(20px,5vw,64px) 30px;border-top:1px solid rgba(201,182,245,.12)}' +
    '.sm-foot .lang-sw{margin:0}.sm-foot .btn{margin-left:auto}' +
    '.sm-anim{opacity:0;transform:translateY(18px);transition:opacity .5s ease,transform .7s cubic-bezier(.16,.84,.2,1)}' +
    'html.sm-open .sm-anim{opacity:1;transform:none;transition-delay:calc(.25s + var(--i,0)*.045s)}' +
    '@media (max-width:1100px){.sm-grid{grid-template-columns:1fr 1fr}}' +
    '@media (max-width:900px){.nav-toggle.sm-btn{display:inline-flex!important;width:40px;height:40px;margin-left:6px;border-radius:12px}.sm-btn i{left:11px;right:11px}.sm-btn i:nth-child(1){top:13px}.sm-btn i:nth-child(2){top:19px;right:16px}.sm-btn i:nth-child(3){top:25px}html.sm-open .sm-btn i:nth-child(1),html.sm-open .sm-btn i:nth-child(3){top:19px}' +
      '#sm-panel{clip-path:circle(0 at calc(100% - 40px) 36px)}html.sm-open #sm-panel{clip-path:circle(150% at calc(100% - 40px) 36px)}.sm-top{min-height:72px;padding:16px 20px}.sm-grid{grid-template-columns:1fr;gap:26px;padding-top:8px}.sm-foot .btn{margin-left:0;width:100%;justify-content:center;text-align:center}}' +
    '@media (prefers-reduced-motion:reduce){#sm-panel,html.sm-open #sm-panel{transition:none}.sm-anim,html.sm-open .sm-anim{transition:none;opacity:1;transform:none}.sm-btn i{transition:none}}';
  var st = document.createElement('style'); st.id = 'site-menu-css'; st.textContent = css; document.head.appendChild(st);

  // fresh button: drops the old mobile-only handler
  var btn = old.cloneNode(false);
  btn.textContent = '';
  btn.className = 'nav-toggle sm-btn';
  btn.setAttribute('aria-label', L.open);
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'sm-panel');
  btn.innerHTML = '<i></i><i></i><i></i>';
  old.parentNode.replaceChild(btn, old);

  var here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  var n = 0;
  function link(a, extraClass) {
    var c = document.createElement('a');
    c.href = a.getAttribute('href');
    c.className = 'sm-l sm-anim' + (extraClass || '');
    c.style.setProperty('--i', n++);
    c.innerHTML = a.innerHTML;
    var p = c.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    if (c.host === location.host && p === here && !c.hash) c.setAttribute('aria-current', 'page');
    return c;
  }
  var big = document.createElement('div'); big.className = 'sm-col sm-big';
  var cols = [];
  var si = document.querySelector('.nav-right .signin'); // Sign in comes first in the phone menu
  (si ? [si] : []).concat([].slice.call(links.children)).forEach(function (el) {
    if (el.classList.contains('has-dd')) {
      var t = el.querySelector('.dd-trigger');
      var col = document.createElement('div'); col.className = 'sm-col';
      var h = document.createElement('h3'); h.className = 'sm-anim'; h.style.setProperty('--i', n++);
      if (t.tagName === 'A') { var ha = document.createElement('a'); ha.href = t.getAttribute('href'); ha.textContent = t.textContent.trim(); h.appendChild(ha); }
      else h.textContent = t.textContent.trim();
      col.appendChild(h);
      el.querySelectorAll('.dd a').forEach(function (a) { col.appendChild(link(a)); });
      cols.push(col);
    } else if (el.tagName === 'A') {
      big.appendChild(link(el));
    }
  });

  var panel = document.createElement('div');
  panel.id = 'sm-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', L.menu);
  var top = document.createElement('div'); top.className = 'sm-top';
  var logo = document.querySelector('.nav .logo-lockup, header .logo-lockup');
  if (logo) { var lc = logo.cloneNode(true); lc.className = 'sm-logo'; lc.removeAttribute('id'); top.appendChild(lc); }
  else { var e = document.createElement('span'); e.className = 'sm-eyebrow'; e.textContent = L.all; top.appendChild(e); }
  var x = document.createElement('button'); x.type = 'button'; x.className = 'nav-toggle sm-btn sm-x'; x.setAttribute('aria-label', L.close); x.innerHTML = '<i></i><i></i><i></i>';
  top.appendChild(x);
  panel.appendChild(top);
  var grid = document.createElement('div'); grid.className = 'sm-grid';
  if (big.children.length) {
    var bh = document.createElement('h3'); bh.className = 'sm-anim'; bh.textContent = L.more;
    big.insertBefore(bh, big.firstChild); grid.appendChild(big);
  }
  cols.forEach(function (c) { grid.appendChild(c); });
  panel.appendChild(grid);
  var foot = document.createElement('div'); foot.className = 'sm-foot';
  var sw = document.querySelector('.nav-right .lang-sw');
  if (sw) { var swc = sw.cloneNode(true); swc.classList.add('sm-anim'); swc.style.setProperty('--i', n++); foot.appendChild(swc); }
  var cta = document.querySelector('.nav-right .btn');
  if (cta) { var cc = cta.cloneNode(true); cc.classList.add('sm-anim'); cc.style.setProperty('--i', n++); foot.appendChild(cc); }
  panel.appendChild(foot);
  document.body.appendChild(panel);

  var lastFocus = null;
  function setOpen(on) {
    document.documentElement.classList.toggle('sm-open', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? L.close : L.open);
    if (on) { lastFocus = document.activeElement; setTimeout(function () { var f = panel.querySelector('a'); f && f.focus({ preventScroll: true }); }, 350); }
    else if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  btn.addEventListener('click', function () { setOpen(!document.documentElement.classList.contains('sm-open')); });
  panel.addEventListener('click', function (e) { if (e.target.closest('a') || e.target.closest('.sm-x')) setOpen(false); });
  document.addEventListener('keydown', function (e) {
    if (!document.documentElement.classList.contains('sm-open')) return;
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key === 'Tab') { // keep focus inside the menu (button + panel)
      var f = [].slice.call(panel.querySelectorAll('a,button'));
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
})();
