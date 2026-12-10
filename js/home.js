/* GIZZE · landing page */
(() => {
  "use strict";
  const { G, db, settings, inr, esc, $, $$, mins, rate, fmtTime, istDate, art, initNav } = window.Gz;
  initNav();

  const t12 = (hhmm) => {
    const [h, m] = String(hhmm).split(":").map(Number);
    const ap = h >= 12 && h < 24 ? "PM" : "AM";
    const hh = h % 12 || 12;
    return m ? `${hh}:${String(m).padStart(2, "0")} ${ap}` : `${hh} ${ap}`;
  };

  /* ---------------- rate card ---------------- */
  const table = $("[data-rate-table]");
  const HEAD = { 30: "", 60: "Most popular", 120: "", 180: "Best value", 15: "", 45: "New" };
  function renderRates(c) {
    const con = G.CONSOLES[c];
    const ms = con.minutes;
    const ps = con.players.slice().reverse();
    const hi = (m) => (c === "ps5" || c === "ps4pro") && (m === 60 || m === 180) ? " col-hi" : "";
    table.innerHTML = `
      <thead><tr><th scope="col"><span class="sr-only">Players</span></th>${ms.map((m) =>
        `<th scope="col" class="${hi(m)}"><small>${HEAD[m] || ""}</small>${mins(m)}</th>`).join("")}</tr></thead>
      <tbody>${ps.map((p) => `
        <tr><th scope="row"><b>${p}</b><span>${c === "vr" ? "headset" : c === "ps2" ? (p === 1 ? "controller" : "controllers") : p === 1 ? "solo" : "players"}</span></th>${ms.map((m) => {
          const r = rate(c, m, p);
          const each = p > 1 ? `<small>${inr(r.amount / p)} each</small>` : `<small>${r.bonus ? `+${r.bonus} min free` : "&nbsp;"}</small>`;
          return `<td class="${hi(m)}"><a href="book/?c=${c}&m=${m}&p=${p}" aria-label="Book ${con.name}, ${p} ${p === 1 ? "player" : "players"}, ${mins(m)}, ${inr(r.amount)}"><b>${inr(r.amount)}</b>${each}</a></td>`;
        }).join("")}</tr>`).join("")}
      </tbody>`;
    $("[data-bonus]").hidden = c !== "ps4pro";
    $("[data-rate-note]").textContent =
      c === "ps2" ? "₹69 per controller, per hour." :
      c === "vr" ? "One player per headset." :
      c === "ps4pro" ? "Same prices as PS5, plus free bonus minutes on hourly bookings." :
      "Big number is the total for the group. Small number is what each person pays.";
  }
  const tabs = $("[data-rate-tabs]");
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]"); if (!b) return;
    $$("[data-c]", tabs).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    renderRates(b.dataset.c);
  });
  tabs.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const all = $$("[data-c]", tabs);
    const i = all.findIndex((x) => x.getAttribute("aria-selected") === "true");
    const n = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    n.focus(); n.click();
  });
  renderRates("ps5");

  /* ---------------- hours ---------------- */
  settings().then((s) => {
    const h = `${t12(s.open_time)} – ${t12(s.close_time)}`;
    $$("[data-hours]").forEach((el) => (el.textContent = h));
    $$("[data-hours-long]").forEach((el) => (el.textContent = `Every day, ${h}`));
  });

  /* ---------------- live: next free slot today ---------------- */
  async function live() {
    if (!db.live) return;
    const box = $("[data-live]");
    const today = istDate();
    const order = [["ps5", 60], ["ps4pro", 60], ["ps2", 60], ["vr", 15]];
    try {
      const res = await Promise.all(order.map(([c, m]) => db.rpc("slot_grid", { p_console: c, p_date: today, p_minutes: m })));
      const rows = order.map(([c], i) => {
        const grid = res[i] || [];
        if (!grid.length || !grid[0].total) return "";
        const next = grid.find((s) => s.free > 0);
        const name = G.CONSOLES[c].name;
        if (!next) return `<a class="livebar__row is-full" href="book/?c=${c}"><strong>${name}</strong><span>Full today</span></a>`;
        const soon = new Date(next.starts_at) - Date.now() < 40 * 60 * 1000;
        return `<a class="livebar__row" href="book/?c=${c}&d=${today}"><strong>${name}</strong><span>${soon ? "Free now" : fmtTime(next.starts_at)}</span></a>`;
      }).join("");
      if (!rows) return;
      $("[data-live-rows]").innerHTML = rows;
      box.hidden = false;
    } catch (e) { /* keep hidden: the page works without it */ }
  }
  live();
  setInterval(() => document.visibilityState === "visible" && live(), 120000);

  /* ---------------- store teaser ---------------- */
  (async () => {
    if (!db.live) return;
    try {
      const ps = await db.select("products", "select=id,slug,name,variant,price,images,stock&stock=gt.0&order=sort.asc,created_at.desc&limit=4");
      if (!ps.length) return;
      $("[data-teaser]").innerHTML = ps.map((p) => `
        <a class="tcard" href="shop/?p=${encodeURIComponent(p.slug)}">
          <div class="tcard__img">${art(p)}</div>
          <div class="tcard__body"><p>${esc(p.name)}</p><small>${esc(p.variant || "")}</small><b>${inr(p.price)}</b></div>
        </a>`).join("");
      $("[data-store-teaser]").hidden = false;
    } catch {}
  })();

  /* ---------------- mobile action bar ---------------- */
  const bar = $("[data-actionbar]");
  const hero = $(".hero");
  const final = $(".final");
  let pastHero = false, atFinal = false;
  const sync = () => bar.classList.toggle("is-on", pastHero && !atFinal);
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting; sync(); }, { rootMargin: "-40% 0px 0px 0px" }).observe(hero);
  new IntersectionObserver(([e]) => { atFinal = e.isIntersecting; sync(); }).observe(final);
})();
