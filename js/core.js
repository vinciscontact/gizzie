/* =========================================================
   GIZZE · core (every public page)
   db · money · cart · nav · toast · booking helpers
   ========================================================= */
(() => {
  "use strict";
  const G = window.GIZZE;
  const live = !!(G.SUPA_URL && G.SUPA_KEY);

  /* ---------------- database (PostgREST over fetch, no SDK) ---------------- */
  async function call(path, opts = {}) {
    if (!live) throw new Error("offline");
    const res = await fetch(`${G.SUPA_URL}/rest/v1/${path}`, {
      ...opts,
      headers: { apikey: G.SUPA_KEY, "Content-Type": "application/json", ...(opts.headers || {}) },
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = (body && (body.message || body.hint)) || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return body;
  }
  const db = {
    live,
    select: (table, query = "") => call(`${table}?${query}`),
    rpc: (fn, args) => call(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args || {}) }),
    imageUrl: (path) => (!path ? "" : /^https?:/.test(path) ? path : `${G.SUPA_URL}/storage/v1/object/public/products/${path}`),
  };

  /* settings from the database override config defaults */
  let settingsP;
  function settings() {
    if (!settingsP) {
      settingsP = (live ? db.select("settings", "select=key,value") : Promise.resolve([]))
        .then((rows) => {
          const s = { open_time: G.hours.open, close_time: G.hours.close, delivery_fee: 0, upi_id: "", upi_name: "Gizze Gaming Arena", whatsapp: G.whatsapp, bookings_open: true, delivery_note: "", game_on: false, game_offer: "", game_code: "", game_target: 200 };
          rows.forEach((r) => (s[r.key] = r.value));
          return s;
        })
        .catch(() => ({ open_time: G.hours.open, close_time: G.hours.close, delivery_fee: 0, upi_id: "", whatsapp: G.whatsapp, bookings_open: true, game_on: false, game_target: 200 }));
    }
    return settingsP;
  }

  /* ---------------- helpers ---------------- */
  const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const wa = (text, to = G.whatsapp) => `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
  const mins = (m) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hr`);
  const rate = (c, m, p) => G.RATES[`${c}:${m}:${p}`];
  const fmtTime = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const fmtDay = (d) => new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const istDate = (d = new Date()) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD

  let toastTimer;
  function toast(msg, kind = "") {
    let el = $(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.dataset.kind = kind;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-on"), 2600);
  }

  /* ---------------- cart ---------------- */
  const CART_KEY = "gizze_cart_v2";
  const read = () => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } };
  const write = (v) => { try { localStorage.setItem(CART_KEY, JSON.stringify(v)); } catch {} };
  const listeners = new Set();
  const snap = (p) => ({ name: p.name, variant: p.variant || "", price: p.price, image: (p.images || [])[0] || "", arena_only: !!p.arena_only, stock: p.stock, category_id: p.category_id });
  const Cart = {
    items: read, // [{ id, qty, p: snapshot }]
    save(items) { write(items); listeners.forEach((fn) => fn(items)); },
    add(product, qty = 1) {
      const items = read();
      const row = items.find((i) => i.id === product.id);
      const max = Math.max(0, product.stock);
      if (row) { row.qty = Math.min(row.qty + qty, max); row.p = snap(product); }
      else items.push({ id: product.id, qty: Math.min(qty, max), p: snap(product) });
      this.save(items.filter((i) => i.qty > 0));
    },
    setQty(id, qty) {
      let items = read();
      const r = items.find((i) => i.id === id);
      if (!r) return;
      if (qty <= 0) items = items.filter((i) => i.id !== id);
      else r.qty = Math.min(qty, Math.max(1, r.p.stock));
      this.save(items);
    },
    /* re-price from fresh product rows; drops anything no longer sold */
    refresh(products) {
      const byId = new Map(products.map((p) => [p.id, p]));
      const items = read().filter((i) => byId.has(i.id)).map((i) => {
        const p = byId.get(i.id);
        return { id: i.id, qty: Math.min(i.qty, p.stock), p: snap(p) };
      }).filter((i) => i.qty > 0);
      this.save(items);
    },
    remove(id) { this.save(read().filter((i) => i.id !== id)); },
    clear() { this.save([]); },
    count() { return read().reduce((s, i) => s + i.qty, 0); },
    subtotal() { return read().reduce((s, i) => s + i.p.price * i.qty, 0); },
    arenaOnly() { return read().some((i) => i.p.arena_only); },
    onChange(fn) { listeners.add(fn); },
  };
  addEventListener("storage", (e) => { if (e.key === CART_KEY) listeners.forEach((fn) => fn(read())); });

  /* product picture, or a plain monogram tile when there is none */
  function art(p, cls = "") {
    const src = db.imageUrl((p.images && p.images[0]) || p.image);
    if (src) return `<img class="${cls}" src="${esc(src)}" alt="${esc(p.name)}" loading="lazy" decoding="async" />`;
    const letters = esc(String(p.name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase());
    return `<span class="mono ${cls}" aria-hidden="true">${letters}</span>`;
  }

  /* ---------------- nav ---------------- */
  function initNav() {
    const nav = $("#nav");
    const burger = $(".burger");
    const menu = $("#mobileMenu");
    if (burger && menu) {
      const setMenu = (open) => {
        burger.setAttribute("aria-expanded", String(open));
        menu.classList.toggle("is-open", open);
        menu.setAttribute("aria-hidden", String(!open));
        document.documentElement.classList.toggle("menu-open", open);
      };
      burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
      $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
      addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));
    }
    const onScroll = () => nav && nav.classList.toggle("is-scrolled", scrollY > 10);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    const badge = () => $$("[data-cart-count]").forEach((b) => { const n = Cart.count(); b.textContent = n; b.hidden = n === 0; });
    Cart.onChange(badge); badge();
    $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
    $$("[data-wa]").forEach((a) => { a.href = wa(a.dataset.wa || "Hi Gizze! I'd like to book a slot."); a.target = "_blank"; a.rel = "noopener"; });
  }

  window.Gz = { G, db, settings, inr, esc, $, $$, wa, mins, rate, fmtTime, fmtDay, istDate, toast, Cart, art, initNav };
})();
