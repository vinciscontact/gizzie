/* GIZZE · motion. Content is only hidden once GSAP has loaded,
   so a blocked CDN or reduced-motion setting never hides anything. */
(() => {
  "use strict";
  if (!window.gsap || !window.ScrollTrigger) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add("anim");

  const items = gsap.utils.toArray("[data-reveal]");
  gsap.set(items, { opacity: 0, y: 24 });
  ScrollTrigger.batch(items, {
    start: "top 92%",
    once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: .7, ease: "power3.out", stagger: .07, overwrite: true }),
  });

  // hero intro
  if (document.querySelector(".hero__logo")) {
    const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
    setTimeout(() => intro.progress() < 1 && intro.progress(1), 3500); // never leave the hero half-faded
    intro
      .from(".hero__logo", { scale: 0.7, autoAlpha: 0, y: 40, duration: 1.1, ease: "expo.out" })
      .from(".hero__chip", { y: -16, autoAlpha: 0, duration: 0.6 }, "-=0.8")
      .from(".hero__tag span", { y: 26, autoAlpha: 0, stagger: 0.12, duration: 0.6 }, "-=0.6")
      .from(".hero__ctas .btn", { y: 22, autoAlpha: 0, stagger: 0.08, duration: 0.6 }, "-=0.4")
      .from(".hero__stats", { y: 22, autoAlpha: 0, duration: 0.6 }, "-=0.4");

    // scroll out: content lifts away, sun rises, grid speeds up
    const scene = window.heroScene;
    const tl = gsap.timeline({ scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 1 } })
      .to(".hero__content", { yPercent: -18, autoAlpha: 0.25, ease: "none" }, 0);
    if (scene) tl.to(scene, { speed: 6, sunLift: 120, ease: "none" }, 0);
  }

  // failsafe: anything still hidden after 3s is shown
  setTimeout(() => items.forEach((el) => { if (+getComputedStyle(el).opacity < .05 && el.getBoundingClientRect().top < innerHeight) gsap.to(el, { opacity: 1, y: 0, duration: .4 }); }), 3000);
})();
