/* GIZZE · Neon Run
   A small runner inside the closing sunset. Steer across three lanes,
   dodge the red blocks, grab gold bolts. Beat the target score and the
   owner's offer (set in Arena → Settings) can be claimed on WhatsApp. */
(() => {
  "use strict";
  const section = document.querySelector(".final");
  const canvas = document.querySelector("[data-game]");
  const startBtn = document.querySelector("[data-game-start]");
  if (!section || !canvas || !startBtn || !canvas.getContext || !window.Gz) return;
  const { settings, wa, esc } = window.Gz;
  const ui = section.querySelector("[data-game-ui]");
  const card = ui.querySelector("[data-g-card]");
  const $score = ui.querySelector("[data-g-score]");
  const $best = ui.querySelector("[data-g-best]");
  const $goal = ui.querySelector("[data-g-goal]");
  const $target = ui.querySelector("[data-g-target]");
  const ctx = canvas.getContext("2d");

  const BEST_KEY = "gizze_neon_best";
  let best = +localStorage.getItem(BEST_KEY) || 0;
  let cfg = { on: false, offer: "", code: "", target: 200 };
  settings().then((s) => {
    cfg = { on: !!s.game_on && !!s.game_code && !!s.game_offer, offer: String(s.game_offer || ""), code: String(s.game_code || ""), target: +s.game_target || 200, wa: String(s.whatsapp || "") || undefined };
    const teaser = section.querySelector("[data-game-teaser]");
    if (cfg.on && teaser) teaser.textContent = ` · score ${cfg.target} to win ${cfg.offer}`;
  });

  /* ---------------- world ---------------- */
  const D = 60;          // draw distance
  const D0 = 6;          // perspective constant
  const PD = 1.2;        // player depth
  let w = 0, h = 0, dpr = 1, horizon = 0, bottom = 0, cx = 0, laneW = 0;
  let stars = [], skyline = [];
  let state = "off";     // off | ready | run | over
  let objs = [], speed = 0, dist = 0, bolts = 0, gap = 0, nextRow = 0, t = 0;
  let lane = 0, px = 0, tilt = 0, flash = 0, shake = 0, raf = 0, last = 0;

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    horizon = h * (w < 700 ? 0.4 : 0.44);
    bottom = h * 0.97;
    cx = w / 2;
    laneW = Math.min(w * 0.3, 260);
    stars = Array.from({ length: Math.round((w * horizon) / 5000) }, () => ({ x: Math.random() * w, y: Math.random() * horizon * 0.9, r: Math.random() * 1.3 + .2, p: Math.random() * 6.28 }));
    skyline = []; let x = -10;
    while (x < w + 20) { const bw = 14 + Math.random() * 40; skyline.push({ x, w: bw, h: 14 + Math.random() * horizon * 0.22 * (Math.abs(x - cx) / cx + .3) }); x += bw + Math.random() * 5; }
  }
  const sc = (d) => D0 / (d + D0);
  const Y = (d) => horizon + (bottom - horizon) * sc(d);
  const X = (l, d) => cx + l * laneW * sc(d);

  /* ---------------- game flow ---------------- */
  function reset() {
    objs = []; speed = 14; dist = 0; bolts = 0; gap = 17; nextRow = 22; lane = 0; px = 0; tilt = 0; flash = 0; shake = 0;
    updateHud();
  }
  const score = () => Math.floor(dist) + bolts * 20;
  function updateHud() {
    $score.textContent = score();
    $best.textContent = Math.max(best, score());
    $goal.hidden = !cfg.on;
    $target.textContent = cfg.target;
  }

  function open() {
    section.classList.add("is-playing");
    canvas.hidden = false; ui.hidden = false;
    size(); reset(); state = "ready"; showCard("ready");
    scrollTo({ top: section.getBoundingClientRect().top + scrollY, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    loopStart();
  }
  function close() {
    state = "off"; cancelAnimationFrame(raf);
    section.classList.remove("is-playing");
    canvas.hidden = true; ui.hidden = true;
    startBtn.focus({ preventScroll: true });
  }
  function run() { reset(); state = "run"; card.hidden = true; canvas.focus({ preventScroll: true }); }
  function crash() {
    state = "over"; shake = 14;
    const s = score();
    if (s > best) { best = s; localStorage.setItem(BEST_KEY, String(best)); }
    updateHud();
    setTimeout(() => showCard("over"), 450);
  }

  function showCard(kind) {
    const s = score();
    const won = cfg.on && s >= cfg.target;
    const touch = matchMedia("(pointer: coarse)").matches;
    const keys = touch ? `<p class="game-card__keys">Tap the left or right side to switch lanes</p>` : `<p class="game-card__keys"><kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd> to switch lanes · <kbd>Esc</kbd> to exit</p>`;
    const goal = cfg.on ? `<p class="game-card__goal">Score <b>${cfg.target}</b> to win <b>${esc(cfg.offer)}</b></p>` : "";
    if (kind === "ready") {
      card.innerHTML = `<small class="game-card__eyebrow">Player 1, ready?</small><h3>Neon Run</h3>
        <p>Dodge the red blocks. Grab the gold bolts for +20.</p>${goal}${keys}
        <button type="button" class="btn" data-g-go>Start</button>`;
    } else if (won) {
      const msg = `Hi Gizze! I scored ${s} in Neon Run on your website. My code: ${cfg.code}. I'd like to book a slot.`;
      card.innerHTML = `<small class="game-card__eyebrow">You beat ${cfg.target}!</small><h3>${s} points</h3>
        <p class="game-card__prize">${esc(cfg.offer)}</p>
        <div class="game-card__code"><small>Your code</small><b>${esc(cfg.code)}</b></div>
        <a class="btn btn--wa" href="${wa(msg, cfg.wa)}" target="_blank" rel="noopener">Claim on WhatsApp</a>
        <div class="game-card__row"><button type="button" class="btn btn--ghost btn--sm" data-g-go>Play again</button><a class="btn btn--ghost btn--sm" href="book/">Book a slot</a></div>
        <p class="game-card__fine">Show the code at the counter. The arena can change or end offers at any time.</p>`;
    } else {
      const near = cfg.on ? (s >= cfg.target * .7 ? `So close. ${cfg.target - s} more for ${esc(cfg.offer)}.` : `Target ${cfg.target} wins ${esc(cfg.offer)}.`) : (s >= best && s > 0 ? "New best!" : `Best: ${best}`);
      card.innerHTML = `<small class="game-card__eyebrow">Game over</small><h3>${s} points</h3><p>${near}</p>
        <button type="button" class="btn" data-g-go>Play again</button>
        <div class="game-card__row"><a class="btn btn--ghost btn--sm" href="book/">Book a slot</a></div>`;
    }
    card.hidden = false;
    const go = card.querySelector("[data-g-go]");
    if (go) { go.onclick = run; go.focus({ preventScroll: true }); }
  }

  /* ---------------- input ---------------- */
  const steer = (dir) => { if (state === "run") lane = Math.max(-1, Math.min(1, lane + dir)); };
  addEventListener("keydown", (e) => {
    if (state === "off") return;
    const k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") { e.preventDefault(); steer(-1); }
    else if (k === "ArrowRight" || k === "d" || k === "D") { e.preventDefault(); steer(1); }
    else if (k === "Escape") { e.preventDefault(); close(); }
    else if ((k === " " || k === "Enter") && state !== "run" && document.activeElement?.tagName !== "A") { e.preventDefault(); run(); }
    else if (k === " " || k === "ArrowUp" || k === "ArrowDown") e.preventDefault();
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "run") return;
    const r = canvas.getBoundingClientRect();
    steer(e.clientX - r.left < r.width / 2 ? -1 : 1);
  });
  ui.querySelector("[data-g-left]").addEventListener("pointerdown", (e) => { e.preventDefault(); steer(-1); });
  ui.querySelector("[data-g-right]").addEventListener("pointerdown", (e) => { e.preventDefault(); steer(1); });
  ui.querySelector("[data-g-exit]").addEventListener("click", close);
  startBtn.addEventListener("click", open);
  addEventListener("resize", () => { if (state !== "off") size(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "run") last = 0; });

  /* ---------------- update ---------------- */
  function spawnRow(d) {
    const lanes = [-1, 0, 1].sort(() => Math.random() - .5);
    const blocks = Math.random() < Math.min(.25 + dist / 2500, .55) ? 2 : 1;
    for (let i = 0; i < blocks; i++) objs.push({ type: "block", lane: lanes[i], d });
    if (Math.random() < .6) objs.push({ type: "bolt", lane: lanes[blocks], d: d + (Math.random() < .5 ? 0 : gap / 2) });
  }
  function update(dt) {
    t += dt;
    px += (lane - px) * Math.min(1, dt * 14);
    tilt += ((lane - px) * 0.35 - tilt) * Math.min(1, dt * 10);
    flash = Math.max(0, flash - dt * 3);
    shake = Math.max(0, shake - dt * 40);
    if (state !== "run") return;
    speed = Math.min(34, speed + dt * 0.45);
    gap = Math.max(8.5, gap - dt * 0.12);
    const step = speed * dt;
    dist += step;
    nextRow -= step;
    if (nextRow <= 0) { spawnRow(D); nextRow = gap; }
    for (const o of objs) {
      o.d -= step;
      if (o.hit) continue;
      if (Math.abs(o.d - PD) < 0.75 && Math.abs(o.lane - px) < 0.5) {
        if (o.type === "bolt") { o.hit = true; bolts++; flash = 1; }
        else { crash(); break; }
      }
    }
    objs = objs.filter((o) => o.d > -2 && !(o.type === "bolt" && o.hit));
    updateHud();
  }

  /* ---------------- draw ---------------- */
  function draw() {
    const ox = shake ? (Math.random() - .5) * shake : 0, oy = shake ? (Math.random() - .5) * shake : 0;
    ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#04060d"); sky.addColorStop(.6, "#071538"); sky.addColorStop(1, "#123a8c");
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, w + 40, horizon + 20);
    for (const s of stars) { ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(s.p + t * 1.2)); ctx.fillStyle = "#fff"; ctx.fillRect(s.x, s.y, s.r, s.r); }
    ctx.globalAlpha = 1;
    // sun
    const R = Math.min(w, h) * .2, sy = horizon - R * .3;
    const sg = ctx.createLinearGradient(0, sy - R, 0, sy + R);
    sg.addColorStop(0, "#fff1a8"); sg.addColorStop(.4, "#ffc21a"); sg.addColorStop(.75, "#ff8a00"); sg.addColorStop(1, "#e2531b");
    ctx.save(); ctx.beginPath(); ctx.arc(cx, sy, R, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill(); ctx.clip();
    ctx.fillStyle = "#0b1a44";
    for (let i = 0; i < 7; i++) { const k = (i + ((t * .35) % 1)) / 7; ctx.fillRect(cx - R, sy + k * R, R * 2, 2 + k * 9); }
    ctx.restore();
    // skyline
    ctx.fillStyle = "#050a1c";
    for (const b of skyline) ctx.fillRect(b.x, horizon - b.h, b.w, b.h + 1);
    // ground
    const gg = ctx.createLinearGradient(0, horizon, 0, h);
    gg.addColorStop(0, "#081a4a"); gg.addColorStop(1, "#04060d");
    ctx.fillStyle = gg; ctx.fillRect(-20, horizon, w + 40, h - horizon + 20);
    // road surface
    ctx.fillStyle = "rgba(4, 6, 13, .55)";
    ctx.beginPath(); ctx.moveTo(X(-1.5, D), Y(D)); ctx.lineTo(X(1.5, D), Y(D)); ctx.lineTo(X(1.5, 0), Y(0)); ctx.lineTo(X(-1.5, 0), Y(0)); ctx.fill();
    // grid: cross lines move toward the player
    ctx.lineWidth = 1.2;
    const sp = 3, off = dist % sp;
    for (let d = sp - off; d < D; d += sp) {
      const a = .15 + sc(d) * .8;
      ctx.strokeStyle = `rgba(47, 125, 255, ${a})`;
      const y = Y(d); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let l = -9.5; l <= 9.5; l += 1) {
      const edge = Math.abs(l) === 1.5, inner = Math.abs(l) === .5;
      ctx.strokeStyle = edge ? "rgba(255, 194, 26, .9)" : inner ? "rgba(255, 255, 255, .22)" : "rgba(90, 162, 255, .35)";
      ctx.lineWidth = edge ? 2.5 : 1.2;
      if (inner) ctx.setLineDash([14, 16]); else ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(X(l, D), Y(D)); ctx.lineTo(X(l, -1.2), Y(-1.2)); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(90, 162, 255, .95)"; ctx.fillRect(0, horizon - 1, w, 2);
    // objects, far to near
    const list = objs.slice().sort((a, b) => b.d - a.d);
    for (const o of list) if (o.d > PD - .2) drawObj(o);
    drawCar();
    for (const o of list) if (o.d <= PD - .2) drawObj(o);
    if (flash) { ctx.fillStyle = `rgba(255, 194, 26, ${flash * .18})`; ctx.fillRect(0, 0, w, h); }
  }
  function drawObj(o) {
    const s = sc(o.d), x = X(o.lane, o.d), y = Y(o.d);
    if (o.d > D - 4) ctx.globalAlpha = Math.max(0, (D - o.d) / 4);
    if (o.type === "block") {
      const bw = laneW * .78 * s, bh = laneW * .42 * s, top = bh * .28;
      ctx.fillStyle = "#b8323a"; ctx.fillRect(x - bw / 2, y - bh - top, bw, top);           // top face
      ctx.fillStyle = "#ff5a5f"; ctx.fillRect(x - bw / 2, y - bh, bw, bh);                  // front face
      ctx.save(); ctx.beginPath(); ctx.rect(x - bw / 2, y - bh, bw, bh); ctx.clip();
      ctx.fillStyle = "rgba(4, 6, 13, .75)";
      const st = Math.max(4, bh * .35);
      for (let i = -bh; i < bw + bh; i += st * 2) {
        ctx.beginPath(); ctx.moveTo(x - bw / 2 + i, y); ctx.lineTo(x - bw / 2 + i + st, y); ctx.lineTo(x - bw / 2 + i + st + bh, y - bh); ctx.lineTo(x - bw / 2 + i + bh, y - bh); ctx.fill();
      }
      ctx.restore();
    } else {
      const r = laneW * .2 * s, by = y - r * 2.2 - Math.sin(t * 6 + o.d) * r * .25;
      ctx.fillStyle = "#ffc21a"; ctx.strokeStyle = "#04060d"; ctx.lineWidth = Math.max(1, r * .12);
      ctx.beginPath();
      ctx.moveTo(x + r * .25, by - r); ctx.lineTo(x - r * .55, by + r * .1); ctx.lineTo(x - r * .02, by + r * .1);
      ctx.lineTo(x - r * .3, by + r); ctx.lineTo(x + r * .6, by - r * .15); ctx.lineTo(x + r * .05, by - r * .15); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawCar() {
    const s = sc(PD), x = X(px, PD), y = Y(PD);
    const cw = laneW * .66 * s * (w < 700 ? 1.3 : 1), ch = cw * .5;
    ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -tilt * .5, 1, 0, 0);
    // tyres
    ctx.fillStyle = "#04060d"; ctx.fillRect(-cw * .5, -ch * .3, cw * .18, ch * .32); ctx.fillRect(cw * .32, -ch * .3, cw * .18, ch * .32);
    // body
    ctx.fillStyle = "#e6ebf4"; ctx.fillRect(-cw * .5, -ch * .72, cw, ch * .5);
    // roof + rear window
    ctx.fillStyle = "#cfd6e4"; ctx.beginPath(); ctx.moveTo(-cw * .34, -ch * .72); ctx.lineTo(-cw * .24, -ch * 1.12); ctx.lineTo(cw * .24, -ch * 1.12); ctx.lineTo(cw * .34, -ch * .72); ctx.fill();
    ctx.fillStyle = "#2f7dff"; ctx.beginPath(); ctx.moveTo(-cw * .27, -ch * .76); ctx.lineTo(-cw * .2, -ch * 1.05); ctx.lineTo(cw * .2, -ch * 1.05); ctx.lineTo(cw * .27, -ch * .76); ctx.fill();
    // tail lights + gold stripe
    ctx.fillStyle = "#ff5a5f"; ctx.fillRect(-cw * .46, -ch * .62, cw * .2, ch * .12); ctx.fillRect(cw * .26, -ch * .62, cw * .2, ch * .12);
    ctx.fillStyle = "#ffc21a"; ctx.fillRect(-cw * .5, -ch * .42, cw, ch * .07);
    ctx.fillStyle = "#04060d"; ctx.fillRect(-cw * .14, -ch * .58, cw * .28, ch * .1);
    ctx.restore();
  }

  /* ---------------- loop ---------------- */
  function frame(now) {
    if (state === "off") return;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
    last = now;
    update(dt); draw();
    raf = requestAnimationFrame(frame);
  }
  function loopStart() { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame); }

  // pause when the section scrolls away
  new IntersectionObserver(([e]) => {
    if (state === "off") return;
    if (!e.isIntersecting) { cancelAnimationFrame(raf); }
    else loopStart();
  }, { threshold: .2 }).observe(section);
  canvas.tabIndex = 0;
})();
