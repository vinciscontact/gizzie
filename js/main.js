/* =========================================================
   GIZZE GAMING ARENA · landing interactions
   - Works without GSAP (builder, menu, canvas all vanilla).
   - GSAP/ScrollTrigger/SplitText/Lenis layer on top when loaded.
   ========================================================= */
(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WA_NUMBER = "918939307821";

  /* ---------------- RATE CARD (single source of truth) ---------------- */
  // index 0/1/2 = 1/2/3 hours
  const RATES = {
    ps5: {
      name: "PS5",
      walkin: { solo: [149, 269, 379], duo: [249, 449, 599], squad: [349, 599, 799] },
      prebook: { duo: [229, 419, 569], squad: [329, 569, 769] },
      old: { solo: [160, 320, 480], duo: [279, 558, 837], squad: [399, 798, 1197] },
    },
    ps4: {
      name: "PS4 Pro",
      walkin: { solo: [129, 229, 329], duo: [219, 399, 549], squad: [299, 529, 699] },
      prebook: { duo: [199, 379, 519], squad: [279, 499, 669] },
      old: { solo: [150, 300, 450], duo: [260, 520, 780], squad: [399, 798, 1197] },
    },
    ps2: { name: "PS2", perControllerHour: 69 },
    vr: { name: "VR", sessions: [150, 249, 349], minutes: [15, 30, 45], base15: 150 },
  };
  const PLAYERS = { solo: "Solo", duo: "Duo", squad: "Squad (3–4)" };

  /* ---------------- SLOT BUILDER ---------------- */
  const builder = $(".builder");
  const state = { console: "ps5", mode: "prebook", players: "duo", controllers: "2", duration: "0" };

  function setRadio(group, val) {
    $$(`[data-group="${group}"] button`, builder).forEach((b) =>
      b.setAttribute("aria-checked", String(b.dataset.val === val))
    );
    state[group] = val;
  }

  function render() {
    const c = state.console;
    const d = +state.duration;
    const isPS = c === "ps5" || c === "ps4";
    const modeGroup = $('[data-show="mode"]', builder);
    const playersSeg = $('[data-group="players"]', builder);
    const ctrlSeg = $('[data-group="controllers"]', builder);
    const legend = $('[data-legend="players"]', builder);
    const durBtns = $$('[data-group="duration"] button', builder);

    modeGroup.hidden = !isPS;
    $('[data-show="players"]', builder).hidden = c === "vr";
    playersSeg.hidden = !isPS;
    ctrlSeg.hidden = c !== "ps2";
    legend.textContent = c === "ps2" ? "Controllers" : "Players";

    // Solo can't be prebooked
    const soloBtn = $('[data-val="solo"]', playersSeg);
    const prebook = isPS && state.mode === "prebook";
    soloBtn.disabled = prebook;
    soloBtn.title = prebook ? "Solo sessions are walk-in only" : "";
    if (prebook && state.players === "solo") setRadio("players", "duo");

    // Duration labels
    const labels = c === "vr" ? ["15 min", "30 min", "45 min"] : ["1 hour", "2 hours", "3 hours"];
    durBtns.forEach((b, i) => (b.textContent = labels[i]));

    let price, old = null, save = "", note = "", label, msg;
    const durLabel = labels[d];

    if (isPS) {
      const r = RATES[c];
      const p = state.players;
      const walk = r.walkin[p][d];
      if (prebook) {
        price = r.prebook[p][d];
        old = walk;
        save = `You save ₹${walk - price} by prebooking`;
        note = "Prebooker perks: no waiting, priority slot, separate offer price.";
      } else {
        price = walk;
        old = r.old[p][d];
        save = `₹${old - price} less than our old price`;
        note = p === "solo"
          ? "Solo sessions are walk-in, subject to availability."
          : "Tip: switch to Prebook to save even more and skip the wait.";
      }
      label = `${r.name} · ${PLAYERS[p]} · ${durLabel} · ${prebook ? "Prebook" : "Walk-in"}`;
      msg = `Hi Gizze! I'd like to ${prebook ? "prebook" : "check availability for"} a ${r.name} slot: ${PLAYERS[p]}, ${durLabel}. Quoted ₹${price}.`;
    } else if (c === "ps2") {
      const n = +state.controllers;
      price = RATES.ps2.perControllerHour * n * (d + 1);
      save = `₹69 × ${n} controller${n > 1 ? "s" : ""} × ${d + 1} hr`;
      note = "90s & early 2k kid's fav. Bring the whole gang.";
      label = `PS2 · ${n} controller${n > 1 ? "s" : ""} · ${durLabel}`;
      msg = `Hi Gizze! I'd like a PS2 slot: ${n} controller${n > 1 ? "s" : ""}, ${durLabel}. Quoted ₹${price}.`;
    } else {
      const v = RATES.vr;
      price = v.sessions[d];
      const linear = v.base15 * (v.minutes[d] / 15);
      old = linear > price ? linear : null;
      save = old ? `Save ₹${linear - price} on the longer session` : "Step into another reality";
      note = d === 2 ? "New 45-minute session." : "Short on time? 15 minutes is plenty to get hooked.";
      label = `VR Gaming · ${durLabel}`;
      msg = `Hi Gizze! I'd like a VR session: ${durLabel}. Quoted ₹${price}.`;
    }

    $('[data-out="label"]').textContent = label;
    $('[data-out="old"]').textContent = old ? `₹${old}` : "";
    const priceEl = $('[data-out="price"]');
    if (priceEl.textContent !== String(price)) {
      priceEl.textContent = price;
      const box = $(".out__price");
      box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump");
    }
    $('[data-out="save"]').textContent = save;
    $('[data-out="note"]').textContent = note;
    $('[data-out="ctaText"]').textContent = prebook ? "Prebook on WhatsApp" : "Ask on WhatsApp";
    $('[data-out="cta"]').href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`;
  }

  if (builder) {
    builder.addEventListener("click", (e) => {
      const btn = e.target.closest("[role=radio]");
      if (!btn || btn.disabled) return;
      const group = btn.closest("[data-group]").dataset.group;
      setRadio(group, btn.dataset.val);
      render();
    });
    // arrow-key support inside each radiogroup
    builder.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      const btn = e.target.closest("[role=radio]");
      if (!btn) return;
      const list = $$("button:not(:disabled)", btn.parentElement);
      const i = list.indexOf(btn) + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1);
      const next = list[(i + list.length) % list.length];
      next.focus(); next.click(); e.preventDefault();
    });
    render();
  }

  // "Price a PS5 slot" buttons pre-select the console
  $$("[data-pick]").forEach((a) =>
    a.addEventListener("click", () => {
      setRadio("console", a.dataset.pick);
      render();
    })
  );

  /* ---------------- NAV / MENU ---------------- */
  const nav = $("#nav");
  const burger = $(".burger");
  const menu = $("#mobileMenu");
  const setMenu = (open) => {
    burger.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
    menu.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = open ? "hidden" : "";
    if (window.__lenis) open ? window.__lenis.stop() : window.__lenis.start();
  };
  burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
  $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

  let lastY = 0;
  const sticky = $(".sticky-cta");
  const pricing = $("#pricing");
  const onScroll = () => {
    const y = scrollY;
    nav.classList.toggle("is-scrolled", y > 40);
    nav.classList.toggle("is-hidden", y > 400 && y > lastY && !menu.classList.contains("is-open"));
    lastY = y;
    const pr = pricing.getBoundingClientRect();
    const inPricing = pr.top < innerHeight && pr.bottom > 0;
    sticky.classList.toggle("is-on", y > innerHeight * 0.8 && !inPricing);
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // active link highlight
  const links = $$(".nav__links a");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((l) => l.classList.toggle("is-active", l.getAttribute("href") === "#" + en.target.id));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("section[id]").forEach((s) => io.observe(s));
  }

  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  $$(".vincis").forEach((a) => a.addEventListener("click", (e) => e.preventDefault()));

  /* ---------------- HERO CANVAS: synthwave sun + grid ---------------- */
  const hero = { speed: 1, sunLift: 0 };
  (function synthwave() {
    const canvas = $(".hero__canvas");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = 1, stars = [], skyline = [], t = 0, running = true, mx = 0, tmx = 0;

    function build() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 9000);
      stars = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h * 0.6, r: Math.random() * 1.3 + 0.2, p: Math.random() * 6.28 }));
      skyline = [];
      let x = -20;
      while (x < w + 40) {
        const bw = 16 + Math.random() * 46;
        const bh = 20 + Math.random() * (h * 0.16) * (Math.abs(x - w / 2) / (w / 2) + 0.25);
        skyline.push({ x, w: bw, h: bh, win: Math.random() > 0.4 });
        x += bw + Math.random() * 6;
      }
    }

    function draw() {
      const horizon = h * 0.62;
      const cx = w / 2 + mx * 40;
      ctx.clearRect(0, 0, w, h);

      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#07020f"); sky.addColorStop(0.55, "#1d0634"); sky.addColorStop(1, "#5a0d5e");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon);

      // stars
      for (const s of stars) {
        const a = 0.35 + 0.65 * Math.abs(Math.sin(s.p + t * 0.02));
        ctx.globalAlpha = a; ctx.fillStyle = "#fff";
        ctx.fillRect(s.x + mx * 8, s.y, s.r, s.r);
      }
      ctx.globalAlpha = 1;

      // sun
      const R = Math.min(w, h) * 0.26;
      const sy = horizon - R * 0.35 - hero.sunLift;
      const sg = ctx.createLinearGradient(0, sy - R, 0, sy + R);
      sg.addColorStop(0, "#ffe066"); sg.addColorStop(0.45, "#ff8a00"); sg.addColorStop(0.75, "#ff1f8f"); sg.addColorStop(1, "#8b2cff");
      ctx.save();
      ctx.shadowColor = "rgba(255, 60, 160, .8)"; ctx.shadowBlur = 80;
      ctx.beginPath(); ctx.arc(cx, sy, R, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
      ctx.restore();
      // sun stripes (cut-outs that scroll down)
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, sy, R + 1, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "#2a0640";
      const bands = 8;
      for (let i = 0; i < bands; i++) {
        const k = ((i + (t * 0.006) % 1) / bands);
        const by = sy + k * R;
        const bh = 2 + k * 10;
        ctx.fillRect(cx - R, by, R * 2, bh);
      }
      ctx.restore();

      // skyline silhouette
      ctx.fillStyle = "#0c0218";
      for (const b of skyline) ctx.fillRect(b.x + mx * 16, horizon - b.h, b.w, b.h + 1);
      ctx.fillStyle = "rgba(255, 120, 220, .55)";
      for (const b of skyline) {
        if (!b.win || b.h < 40) continue;
        for (let yy = horizon - b.h + 8; yy < horizon - 6; yy += 9)
          for (let xx = b.x + 4; xx < b.x + b.w - 4; xx += 7)
            if (((xx * 7 + yy * 13) | 0) % 5 === 0) ctx.fillRect(xx + mx * 16, yy, 2, 3);
      }

      // ground
      const gg = ctx.createLinearGradient(0, horizon, 0, h);
      gg.addColorStop(0, "#1a0330"); gg.addColorStop(1, "#07020f");
      ctx.fillStyle = gg; ctx.fillRect(0, horizon, w, h - horizon);

      // horizon glow line
      ctx.fillStyle = "rgba(255, 60, 199, .9)";
      ctx.fillRect(0, horizon - 1, w, 2);

      // grid
      ctx.lineWidth = 1.2;
      const rows = 18;
      const off = (t * 0.012 * hero.speed) % 1;
      for (let i = 0; i < rows; i++) {
        const p = (i + off) / rows;
        const y = horizon + (h - horizon) * Math.pow(p, 2.4);
        ctx.strokeStyle = `rgba(255, 60, 199, ${0.15 + p * 0.75})`;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      const cols = 22;
      const spread = w * 0.16;
      for (let k = -cols; k <= cols; k++) {
        const xb = cx + k * spread;
        const xt = cx + k * spread * 0.05;
        ctx.strokeStyle = `rgba(160, 70, 255, ${0.55 - Math.min(Math.abs(k) / cols, 1) * 0.35})`;
        ctx.beginPath(); ctx.moveTo(xt, horizon); ctx.lineTo(xb, h); ctx.stroke();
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
    addEventListener("resize", () => { build(); if (reduceMotion) draw(); });
    if (reduceMotion) { draw(); return; }
    addEventListener("pointermove", (e) => { tmx = (e.clientX / innerWidth - 0.5) * 2; }, { passive: true });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([en]) => {
        const was = running; running = en.isIntersecting;
        if (running && !was) requestAnimationFrame(loop);
      }).observe(canvas);
    }
    requestAnimationFrame(loop);
  })();

  /* ---------------- MOTION LAYER (GSAP) ---------------- */
  const loader = $(".loader");
  const killLoader = () => loader && loader.remove();

  function startMotion() {
    const hasGsap = window.gsap && window.ScrollTrigger;
    if (!hasGsap || reduceMotion) {
      // Static but complete page
      if (loader) { loader.style.transition = "opacity .4s"; loader.style.opacity = "0"; setTimeout(killLoader, 450); }
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    const hasSplit = !!window.SplitText;
    if (hasSplit) gsap.registerPlugin(SplitText);
    document.documentElement.classList.add("anim");
    gsap.defaults({ ease: "power3.out", duration: 0.9 });

    // Smooth scroll (desktop pointer only; native on touch)
    if (window.Lenis && matchMedia("(pointer: fine)").matches) {
      const lenis = new Lenis({ lerp: 0.1 });
      window.__lenis = lenis;
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
      $$('a[href^="#"]').forEach((a) =>
        a.addEventListener("click", (e) => {
          const id = a.getAttribute("href");
          if (id.length < 2) return;
          const target = $(id);
          if (!target) return;
          e.preventDefault();
          lenis.scrollTo(target, { offset: id === "#home" ? 0 : -70, duration: 1.4 });
        })
      );
    }

    // Preloader → hero intro
    const intro = gsap.timeline({ paused: true });
    const heroTag = $(".hero__tag");

    const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
    const counter = { v: 0 };
    const loadTl = gsap.timeline();
    loadTl
      .to(counter, {
        v: 100, duration: 1.3, ease: "power2.inOut",
        onUpdate: () => { const n = $(".loader__num"); if (n) n.textContent = Math.round(counter.v); },
      })
      .to(".loader__bar span", { scaleX: 1, duration: 1.3, ease: "power2.inOut" }, 0);

    // Fail-safe: fonts may hang on slow networks; never wait longer than 3.5s.
    const fontsOrTimeout = Promise.race([fontsReady, new Promise((r) => setTimeout(r, 3500))]);
    Promise.all([fontsOrTimeout, new Promise((r) => loadTl.eventCallback("onComplete", r))]).then(() => {
      buildHeroIntro();
      gsap.timeline()
        .to(".loader__inner", { scale: 0.9, autoAlpha: 0, duration: 0.4, ease: "power2.in" })
        .to(loader, { clipPath: "inset(0 0 100% 0)", duration: 0.8, ease: "expo.inOut", onComplete: killLoader }, "-=0.05")
        .add(() => intro.play(), "-=0.45");
      buildScroll();
    });

    function buildHeroIntro() {
      gsap.set(".hero [data-reveal]", { visibility: "visible" });
      intro
        .from(".hero__logo", { scale: 0.6, autoAlpha: 0, y: 40, filter: "blur(20px)", duration: 1.3, ease: "expo.out" })
        .from(".hero .chip", { y: -20, autoAlpha: 0, duration: 0.7 }, "-=0.9");
      if (hasSplit) {
        const split = SplitText.create(heroTag, { type: "chars" });
        intro.from(split.chars, { yPercent: 120, rotationX: -90, autoAlpha: 0, transformOrigin: "50% 100%", stagger: 0.025, duration: 0.8, ease: "back.out(1.7)" }, "-=0.8");
      } else {
        intro.from(heroTag, { y: 30, autoAlpha: 0 }, "-=0.8");
      }
      intro
        .from(".hero__cta .btn", { y: 30, autoAlpha: 0, stagger: 0.1, duration: 0.7 }, "-=0.5")
        .from(".hero__stats", { y: 30, autoAlpha: 0, duration: 0.7 }, "-=0.5");
    }

    function buildScroll() {
      // --- text reveals (outside hero) ---
      $$("[data-reveal='lines']").forEach((el) => {
        if (el.closest(".hero")) return;
        gsap.set(el, { visibility: "visible" });
        if (hasSplit) {
          SplitText.create(el, {
            type: "lines", mask: "lines", autoSplit: true,
            onSplit: (self) => {
              // give masks breathing room so descenders and ₹ signs never get clipped
              if (self.masks && self.masks.length) gsap.set(self.masks, { paddingTop: "0.12em", paddingBottom: "0.12em", marginTop: "-0.12em", marginBottom: "-0.12em" });
              return gsap.from(self.lines, {
                yPercent: 115, duration: 1, ease: "power4.out", stagger: 0.1,
                scrollTrigger: { trigger: el, start: "top 88%", once: true },
              });
            },
          });
        } else {
          gsap.from(el, { y: 40, autoAlpha: 0, scrollTrigger: { trigger: el, start: "top 88%", once: true } });
        }
      });
      $$("[data-reveal='fade']").forEach((el) => {
        if (el.closest(".hero")) return;
        gsap.set(el, { visibility: "visible" });
        gsap.from(el, { y: 30, autoAlpha: 0, scrollTrigger: { trigger: el, start: "top 90%", once: true } });
      });

      // --- cards: batch rise-in ---
      gsap.set("[data-card]", { autoAlpha: 0, y: 50 });
      ScrollTrigger.batch("[data-card]", {
        start: "top 92%", once: true,
        onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, stagger: 0.1, duration: 0.8, overwrite: true, clearProps: "transform" }),
      });

      const mm = gsap.matchMedia();

      // --- hero scroll-out: logo lifts, grid speeds up ---
      gsap.timeline({ scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 1 } })
        .to(".hero__content", { yPercent: -25, autoAlpha: 0.2, ease: "none" }, 0)
        .to(hero, { speed: 6, sunLift: 120, ease: "none" }, 0);

      // --- price drop: big number scales in (value never shown partially) ---
      gsap.from(".drop__num", {
        scale: 0.75, ease: "none",
        scrollTrigger: { trigger: ".drop__big", start: "top 90%", end: "center 45%", scrub: 1 },
      });

      // --- marquee skews with scroll velocity ---
      const skewTo = gsap.quickTo(".marquee__track", "skewX", { duration: 0.4, ease: "power3" });
      ScrollTrigger.create({
        onUpdate: (self) => skewTo(gsap.utils.clamp(-6, 6, self.getVelocity() / -400)),
      });

      // --- arena: horizontal scroll on desktop ---
      mm.add("(min-width: 801px)", () => {
        const track = $(".arena__track");
        const dist = () => Math.max(0, track.scrollWidth - innerWidth);
        const tween = gsap.to(track, {
          x: () => -dist(), ease: "none",
          scrollTrigger: {
            trigger: ".arena__pin", start: "top top", end: () => "+=" + dist(),
            pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
          },
        });
        // each card's title and rate table slide in as the track moves
        $$(".zone").forEach((z) => {
          gsap.from($(".rates-wrap", z), {
            x: 80, autoAlpha: 0, ease: "none",
            scrollTrigger: { trigger: z, containerAnimation: tween, start: "left 90%", end: "left 40%", scrub: true },
          });
          gsap.from($(".chrome", z), {
            x: 60, autoAlpha: 0, ease: "none",
            scrollTrigger: { trigger: z, containerAnimation: tween, start: "left 95%", end: "left 45%", scrub: true },
          });
        });
      });
      mm.add("(max-width: 800px)", () => {
        $$(".zone").forEach((z) =>
          gsap.from(z, { y: 60, autoAlpha: 0, scrollTrigger: { trigger: z, start: "top 88%", once: true } })
        );
      });

      // --- perks title subtle scale scrub ---
      gsap.from(".perks__title", {
        scale: 0.8, letterSpacing: "0.1em", ease: "none",
        scrollTrigger: { trigger: ".perks", start: "top 85%", end: "top 30%", scrub: 1 },
      });

      // --- footer giant word rises ---
      gsap.from(".footer__big", {
        yPercent: 50, autoAlpha: 0, ease: "none",
        scrollTrigger: { trigger: ".footer", start: "top bottom", end: "top 40%", scrub: 1 },
      });

      // magnetic buttons (desktop)
      if (matchMedia("(pointer: fine)").matches) {
        $$(".btn").forEach((b) => {
          const xTo = gsap.quickTo(b, "x", { duration: 0.4, ease: "power3" });
          const yTo = gsap.quickTo(b, "y", { duration: 0.4, ease: "power3" });
          b.addEventListener("pointermove", (e) => {
            const r = b.getBoundingClientRect();
            xTo((e.clientX - r.left - r.width / 2) * 0.18);
            yTo((e.clientY - r.top - r.height / 2) * 0.25);
          });
          b.addEventListener("pointerleave", () => { xTo(0); yTo(0); });
        });
      }

      // layout changes after split/images/details toggles
      addEventListener("load", () => ScrollTrigger.refresh());
      $$("details").forEach((d) => d.addEventListener("toggle", () => ScrollTrigger.refresh()));
      ScrollTrigger.refresh();
    }
  }

  // Scripts are deferred, so everything is parsed by now.
  try { startMotion(); }
  catch (err) {
    console.error(err);
    document.documentElement.classList.remove("anim");
    killLoader();
  }
})();
