/* GIZZE · Arena theme: Light / Dark / Auto (follows the phone). Loaded in <head> so there's no flash. */
(() => {
  const KEY = "gizze_arena_theme";
  const mq = matchMedia("(prefers-color-scheme: light)");
  const pref = () => localStorage.getItem(KEY) || "auto";
  function apply() {
    const p = pref();
    const t = p === "auto" ? (mq.matches ? "light" : "dark") : p;
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = t === "light" ? "#f2f2f7" : "#000000";
    document.querySelectorAll(".theme button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.theme === p)));
  }
  const ICONS = {
    light: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
    auto: '<svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M11 18h2"/></svg>',
  };
  const NAMES = { light: "Light", dark: "Dark", auto: "Match phone" };
  function mount() {
    document.querySelectorAll("[data-theme-switch]").forEach((el) => {
      el.className = "theme"; el.setAttribute("role", "group"); el.setAttribute("aria-label", "Appearance");
      el.innerHTML = ["light", "dark", "auto"].map((k) => `<button type="button" data-theme="${k}" title="${NAMES[k]}" aria-label="${NAMES[k]}">${ICONS[k]}</button>`).join("");
      el.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-theme]"); if (!b) return;
        localStorage.setItem(KEY, b.dataset.theme); apply();
      });
    });
    apply();
  }
  apply();
  mq.addEventListener("change", apply);
  addEventListener("storage", (e) => { if (e.key === KEY) apply(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
