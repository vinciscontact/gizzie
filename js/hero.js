/* GIZZE · hero scene: night sky, striped sun, city skyline, moving grid.
   Plain canvas, no libraries. Pauses when off screen. Colours follow the logo:
   navy sky, bolt-gold sun, electric-blue grid. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hero = document.querySelector(".hero__canvas");
  if (hero) window.heroScene = make(hero, { parallax: true });
  document.querySelectorAll("canvas.synth").forEach((c) => make(c, {
    horizon: +c.dataset.horizon || 0, sun: +c.dataset.sun || 0, sunx: +c.dataset.sunx || 0,
  }));

  function make(canvas, opt) {
  if (!canvas.getContext) return null;
  const ctx = canvas.getContext("2d");
  const scene = { speed: 1, sunLift: 0 };
  let w = 0, h = 0, dpr = 1, stars = [], skyline = [], t = 0, running = true, mx = 0, tmx = 0;

  function build() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((w * h) / 9000);
    stars = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h * 0.55, r: Math.random() * 1.3 + 0.2, p: Math.random() * 6.28 }));
    skyline = [];
    let x = -20;
    while (x < w + 40) {
      const bw = 16 + Math.random() * 46;
      const bh = 20 + Math.random() * (h * 0.16) * (Math.abs(x - w / 2) / (w / 2) + 0.25);
      skyline.push({ x, w: bw, h: bh, win: Math.random() > 0.4 });
      x += bw + Math.random() * 6;
    }
  }

  function horizonY() { return h * (opt.horizon || (w < 700 ? 0.56 : 0.62)); }

  function draw() {
    const horizon = horizonY();
    const cx = (opt.sunx && w > 700 ? w * opt.sunx : w / 2) + mx * 40;
    ctx.clearRect(0, 0, w, h);

    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#04060d"); sky.addColorStop(0.55, "#071538"); sky.addColorStop(1, "#123a8c");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon);

    for (const s of stars) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(s.p + t * 0.02));
      ctx.fillStyle = "#fff";
      ctx.fillRect(s.x + mx * 8, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    // sun
    const R = Math.min(w, h) * (opt.sun ? opt.sun * (opt.sunx && w < 700 ? .55 : 1) : (w < 700 ? 0.34 : 0.26));
    const sy = horizon - R * 0.35 - scene.sunLift;
    const sg = ctx.createLinearGradient(0, sy - R, 0, sy + R);
    sg.addColorStop(0, "#fff1a8"); sg.addColorStop(0.4, "#ffc21a"); sg.addColorStop(0.75, "#ff8a00"); sg.addColorStop(1, "#e2531b");
    ctx.save();
    ctx.shadowColor = "rgba(255, 170, 30, .55)"; ctx.shadowBlur = 70;
    ctx.beginPath(); ctx.arc(cx, sy, R, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, sy, R + 1, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#0b1a44";
    const bands = 8;
    for (let i = 0; i < bands; i++) {
      const k = (i + ((t * 0.006) % 1)) / bands;
      ctx.fillRect(cx - R, sy + k * R, R * 2, 2 + k * 10);
    }
    ctx.restore();

    // skyline
    ctx.fillStyle = "#050a1c";
    for (const b of skyline) ctx.fillRect(b.x + mx * 16, horizon - b.h, b.w, b.h + 1);
    ctx.fillStyle = "rgba(255, 194, 26, .5)";
    for (const b of skyline) {
      if (!b.win || b.h < 40) continue;
      for (let yy = horizon - b.h + 8; yy < horizon - 6; yy += 9)
        for (let xx = b.x + 4; xx < b.x + b.w - 4; xx += 7)
          if (((xx * 7 + yy * 13) | 0) % 5 === 0) ctx.fillRect(xx + mx * 16, yy, 2, 3);
    }

    // ground + horizon line
    const gg = ctx.createLinearGradient(0, horizon, 0, h);
    gg.addColorStop(0, "#081a4a"); gg.addColorStop(1, "#04060d");
    ctx.fillStyle = gg; ctx.fillRect(0, horizon, w, h - horizon);
    ctx.fillStyle = "rgba(90, 162, 255, .95)";
    ctx.fillRect(0, horizon - 1, w, 2);

    // grid
    ctx.lineWidth = 1.2;
    const rows = 18;
    const off = (t * 0.012 * scene.speed) % 1;
    for (let i = 0; i < rows; i++) {
      const p = (i + off) / rows;
      const y = horizon + (h - horizon) * Math.pow(p, 2.4);
      ctx.strokeStyle = `rgba(47, 125, 255, ${0.15 + p * 0.75})`;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const cols = 22, spread = w * 0.16;
    for (let k = -cols; k <= cols; k++) {
      ctx.strokeStyle = `rgba(90, 162, 255, ${0.55 - Math.min(Math.abs(k) / cols, 1) * 0.35})`;
      ctx.beginPath(); ctx.moveTo(cx + k * spread * 0.05, horizon); ctx.lineTo(cx + k * spread, h); ctx.stroke();
    }
  }

  function loop() {
    if (!running) return;
    t += 1;
    mx += (tmx - mx) * 0.05;
    draw();
    requestAnimationFrame(loop);
  }

  build();
  addEventListener("resize", () => { build(); draw(); });
  if (reduce) { draw(); return scene; }
  if (opt.parallax && matchMedia("(pointer: fine)").matches) addEventListener("pointermove", (e) => { tmx = (e.clientX / innerWidth - 0.5) * 2; }, { passive: true });
  new IntersectionObserver(([en]) => {
    const was = running; running = en.isIntersecting;
    if (running && !was) requestAnimationFrame(loop);
  }).observe(canvas);
  requestAnimationFrame(loop);
  return scene;
  }
})();
