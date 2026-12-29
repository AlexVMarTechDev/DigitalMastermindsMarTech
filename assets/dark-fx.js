/* Dark-section tech background: circuit traces with travelling pulses,
   slow glowing orbs and a constellation of linked dots. */
(function () {
  var SEL = "section.voice, section.engine, .stats, footer, .final-cta, [data-dark-fx]";
  var hosts = [].slice.call(document.querySelectorAll(SEL)).filter(function (el) {
    var m = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    var bgImg = getComputedStyle(el).backgroundImage;
    var dark = (m.length >= 3 && (m[3] === undefined || m[3] > 0) && m[0] + m[1] + m[2] < 200) || el.hasAttribute("data-dark-fx");
    var darkImg = /rgba?\((\d{1,2}|1[0-4]\d), ?(\d{1,2}|1[0-4]\d), ?(\d{1,2}|[1-5]\d)[,)]/.test(bgImg);
    return (dark || darkImg) && el.offsetWidth > 300;
  });
  if (!hosts.length) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var css = document.createElement("style");
  css.textContent = ".dfx-host{isolation:isolate}.dfx{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:0;transition:opacity 1.2s ease}.dfx.on{opacity:1}";
  document.head.appendChild(css);
  var DPR = Math.min(window.devicePixelRatio || 1, 2);

  hosts.forEach(function (host) {
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.classList.add("dfx-host");
    var cv = document.createElement("canvas");
    cv.className = "dfx"; cv.setAttribute("aria-hidden", "true");
    host.insertBefore(cv, host.firstChild);
    var ctx = cv.getContext("2d"), W = 0, H = 0, traces = [], pulses = [], orbs = [], dots = [], visible = false, raf = 0, t0 = performance.now();

    function rnd(a, b) { return a + Math.random() * (b - a); }
    function build() {
      var r = host.getBoundingClientRect(); W = r.width; H = r.height;
      cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      var g = 46; traces = [];
      var n = Math.round(W * H / 26000);
      for (var i = 0; i < n; i++) {
        var x = Math.round(rnd(0, W) / g) * g, y = Math.round(rnd(0, H) / g) * g, pts = [[x, y]], horiz = Math.random() < .5;
        for (var s = 0; s < 3 + (Math.random() * 3 | 0); s++) {
          var len = g * (1 + (Math.random() * 4 | 0));
          if (horiz) x += Math.random() < .5 ? len : -len; else y += Math.random() < .5 ? len : -len;
          pts.push([x, y]); horiz = !horiz;
        }
        var L = 0; for (var k = 1; k < pts.length; k++) L += Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]);
        traces.push({ p: pts, L: L, hue: Math.random() });
      }
      pulses = traces.filter(function () { return Math.random() < .45; }).map(function (tr) { return { tr: tr, d: rnd(0, tr.L), v: rnd(40, 90) }; });
      orbs = [0, 1, 2].map(function (i) { return { x: rnd(.1, .9) * W, y: rnd(.1, .9) * H, r: rnd(.28, .45) * Math.max(W, H), ph: rnd(0, 6.28), sp: rnd(.00006, .00012), c: i % 2 ? "217,70,239" : "139,92,246" }; });
      dots = []; var dn = Math.round(W * H / 30000);
      for (var j = 0; j < dn; j++) dots.push({ x: rnd(0, W), y: rnd(0, H), vx: rnd(-.12, .12), vy: rnd(-.12, .12), r: rnd(.8, 1.8) });
    }
    function at(tr, d) {
      var p = tr.p;
      for (var k = 1; k < p.length; k++) {
        var sl = Math.abs(p[k][0] - p[k - 1][0]) + Math.abs(p[k][1] - p[k - 1][1]);
        if (d <= sl) { var f = sl ? d / sl : 0; return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * f, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * f]; }
        d -= sl;
      }
      return p[p.length - 1];
    }
    function col(h, a) { return "rgba(" + Math.round(139 + 78 * h) + "," + Math.round(92 - 22 * h) + "," + Math.round(246 - 7 * h) + "," + a + ")"; }
    function frame(now) {
      var t = now - t0, dt = 16;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      orbs.forEach(function (o) {
        var x = o.x + Math.sin(t * o.sp + o.ph) * W * .12, y = o.y + Math.cos(t * o.sp * 1.3 + o.ph) * H * .14;
        var g = ctx.createRadialGradient(x, y, 0, x, y, o.r);
        g.addColorStop(0, "rgba(" + o.c + ",.2)"); g.addColorStop(1, "rgba(" + o.c + ",0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      });
      ctx.lineWidth = 1;
      traces.forEach(function (tr) {
        ctx.strokeStyle = col(tr.hue, .2); ctx.beginPath(); ctx.moveTo(tr.p[0][0] + .5, tr.p[0][1] + .5);
        for (var k = 1; k < tr.p.length; k++) ctx.lineTo(tr.p[k][0] + .5, tr.p[k][1] + .5);
        ctx.stroke();
        var e = tr.p[tr.p.length - 1]; ctx.fillStyle = col(tr.hue, .35); ctx.fillRect(e[0] - 1.5, e[1] - 1.5, 3, 3);
      });
      pulses.forEach(function (p) {
        if (!reduce) { p.d += p.v * dt / 1000; if (p.d > p.tr.L) p.d = 0; }
        for (var s = 0; s < 10; s++) {
          var q = at(p.tr, Math.max(0, p.d - s * 4)); ctx.fillStyle = col(p.tr.hue, (1 - s / 10) * .55);
          ctx.beginPath(); ctx.arc(q[0], q[1], s ? 1.4 : 2.4, 0, 6.29); ctx.fill();
        }
      });
      dots.forEach(function (d) {
        if (!reduce) { d.x += d.vx; d.y += d.vy; if (d.x < 0 || d.x > W) d.vx *= -1; if (d.y < 0 || d.y > H) d.vy *= -1; }
      });
      for (var i = 0; i < dots.length; i++) {
        var a = dots[i];
        for (var j = i + 1; j < dots.length; j++) {
          var b = dots[j], dx = a.x - b.x, dy = a.y - b.y, dd = dx * dx + dy * dy;
          if (dd < 14000) { ctx.strokeStyle = "rgba(201,182,245," + (.14 * (1 - dd / 14000)) + ")"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        ctx.fillStyle = "rgba(221,210,255," + (.35 + .3 * Math.sin(t / 900 + i)) + ")"; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.29); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      if (visible && !reduce) raf = requestAnimationFrame(frame);
    }
    build(); frame(performance.now()); cv.classList.add("on");
    var rt; addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { build(); frame(performance.now()); }, 200); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting; cancelAnimationFrame(raf);
        if (visible && !reduce) raf = requestAnimationFrame(frame);
      }, { rootMargin: "100px" }).observe(host);
    }
  });
})();
