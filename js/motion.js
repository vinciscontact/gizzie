/* GIZZE · motion. Content is only hidden once GSAP has loaded,
   so a blocked CDN or reduced-motion setting never hides anything.
   Prices are never animated as numbers: they appear whole. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;

  // without GSAP (or with reduced motion) meters and steps simply show
  if (!window.gsap || !window.ScrollTrigger || reduce) {
    document.querySelectorAll(".meter").forEach((m) => m.classList.add("is-on"));
    document.querySelectorAll(".step").forEach((s) => s.classList.add("is-on"));
    return;
  }
  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add("anim");

  /* ---------- headline word masks ---------- */
  const splitWords = (el) => {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const w = document.createElement("span"); w.className = "w";
            const i = document.createElement("span"); i.textContent = part;
            w.append(i); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(el);
    return el.querySelectorAll(".w > span");
  };
  const heads = gsap.utils.toArray("main section:not(.hero) .h2[data-reveal], .final__title[data-reveal]");
  heads.forEach((h) => {
    h.removeAttribute("data-reveal");
    const words = splitWords(h);
    gsap.set(words, { yPercent: 110 });
    ScrollTrigger.create({
      trigger: h, start: "top 90%", once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: .8, ease: "power4.out", stagger: .06 }),
    });
  });

  /* ---------- generic reveals ---------- */
  const items = gsap.utils.toArray("[data-reveal]");
  gsap.set(items, { opacity: 0, y: 24 });
  ScrollTrigger.batch(items, {
    start: "top 92%", once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: .7, ease: "power3.out", stagger: .07, overwrite: true }),
  });

  /* ---------- hero ---------- */
  if (document.querySelector(".hero__logo")) {
    const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
    setTimeout(() => intro.progress() < 1 && intro.progress(1), 3500);
    intro
      .from(".hero__logo", { scale: 0.7, autoAlpha: 0, y: 40, duration: 1.1, ease: "expo.out" })
      .from(".hero__chip", { y: -16, autoAlpha: 0, duration: 0.6 }, "-=0.8")
      .from(".hero__tag span", { y: 26, autoAlpha: 0, stagger: 0.12, duration: 0.6 }, "-=0.6")
      .from(".hero__ctas .btn", { y: 22, autoAlpha: 0, stagger: 0.08, duration: 0.6 }, "-=0.4")
      .from(".hero__stats", { y: 22, autoAlpha: 0, duration: 0.6 }, "-=0.4");
    const scene = window.heroScene;
    const tl = gsap.timeline({ scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 1 } })
      .to(".hero__content", { yPercent: -18, autoAlpha: 0.25, ease: "none" }, 0);
    if (scene) tl.to(scene, { speed: 6, sunLift: 120, ease: "none" }, 0);
  }

  /* ---------- tickers: speed and direction follow the scroll ---------- */
  const tracks = gsap.utils.toArray("[data-ticker]").map((t) => {
    const dir = +t.dataset.ticker;
    return gsap.fromTo(t, { xPercent: dir > 0 ? 0 : -50 }, { xPercent: dir > 0 ? -50 : 0, duration: 30, ease: "none", repeat: -1 });
  });
  if (tracks.length) {
    let target = 1;
    ScrollTrigger.create({
      onUpdate: (self) => {
        const v = Math.abs(self.getVelocity()) / 250;
        target = (self.direction || 1) * gsap.utils.clamp(1, 7, v);
        tracks.forEach((tw) => tw.timeScale(target));
      },
    });
    // ease back to cruising speed (keeping the last direction) when scrolling stops
    gsap.ticker.add(() => {
      const rest = target < 0 ? -1 : 1;
      target += (rest - target) * .05;
      tracks.forEach((tw) => tw.timeScale(target));
    });
  }

  /* ---------- outlined background words drift ---------- */
  gsap.utils.toArray("[data-bgword]").forEach((el, i) => {
    gsap.fromTo(el, { xPercent: i % 2 ? -30 : 5 }, {
      xPercent: i % 2 ? 0 : -25, ease: "none",
      scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: .6 },
    });
  });

  /* ---------- bonus meters fill ---------- */
  ScrollTrigger.batch(".meter", { start: "top 90%", once: true, onEnter: (b) => b.forEach((m, i) => setTimeout(() => m.classList.add("is-on"), i * 180)) });

  /* ---------- steps: the path draws as you scroll ---------- */
  const steps = document.querySelector("[data-steps]");
  if (steps) {
    const fill = steps.querySelector("[data-steps-fill]");
    const nodes = [...steps.querySelectorAll(".step")];
    fill.style.setProperty("--p", 0);
    ScrollTrigger.create({
      trigger: steps, start: "top 78%", end: "bottom 55%", scrub: .4,
      onUpdate: (self) => {
        fill.style.setProperty("--p", self.progress.toFixed(3));
        nodes.forEach((n, i) => n.classList.toggle("is-on", self.progress >= i / nodes.length + .02 || self.progress > .98));
      },
    });
    gsap.from(nodes, { y: 30, opacity: 0, stagger: .12, duration: .7, ease: "power3.out", scrollTrigger: { trigger: steps, start: "top 85%", once: true } });
  }

  /* ---------- consoles: dealt onto the table, tilt toward the pointer ---------- */
  const cards = gsap.utils.toArray("[data-console]");
  if (cards.length) {
    gsap.set(cards, { y: 90, rotate: (i) => [-6, 4, -3, 6][i % 4], opacity: 0 });
    ScrollTrigger.create({
      trigger: ".consoles", start: "top 85%", once: true,
      onEnter: () => gsap.to(cards, { y: 0, rotate: 0, opacity: 1, duration: .9, ease: "back.out(1.4)", stagger: .1 }),
    });
    gsap.from(".console__glyph", { yPercent: 30, ease: "none", scrollTrigger: { trigger: ".consoles", start: "top bottom", end: "bottom top", scrub: .8 } });
    if (fine) cards.forEach((c) => {
      const rx = gsap.quickTo(c, "rotationX", { duration: .4, ease: "power3" });
      const ry = gsap.quickTo(c, "rotationY", { duration: .4, ease: "power3" });
      c.addEventListener("pointermove", (e) => {
        const r = c.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - .5) * 10);
        rx(-((e.clientY - r.top) / r.height - .5) * 10);
      });
      c.addEventListener("pointerleave", () => { rx(0); ry(0); });
    });
  }

  /* ---------- faq + visit ---------- */
  if (document.querySelector(".faq__list"))
    gsap.from(".faq__list details", { x: 30, opacity: 0, stagger: .06, duration: .6, ease: "power3.out", scrollTrigger: { trigger: ".faq__list", start: "top 85%", once: true } });
  if (document.querySelector(".visit__map"))
    gsap.from(".visit__map", { clipPath: "inset(0 0 100% 0)", duration: 1, ease: "power3.inOut", scrollTrigger: { trigger: ".visit__map", start: "top 85%", once: true } });

  /* ---------- final: content rises out of the horizon ---------- */
  if (document.querySelector(".final__in"))
    gsap.from(".final__in", { yPercent: 12, ease: "none", scrollTrigger: { trigger: ".final", start: "top bottom", end: "center center", scrub: .6 } });

  // failsafe: anything still hidden after 3s near the viewport is shown
  setTimeout(() => {
    [...items, ...cards].forEach((el) => {
      if (+getComputedStyle(el).opacity < .05 && el.getBoundingClientRect().top < innerHeight) gsap.to(el, { opacity: 1, y: 0, rotate: 0, duration: .4 });
    });
  }, 3000);
})();
