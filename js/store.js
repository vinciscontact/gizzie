/* =========================================================
   GIZZE STORE · shared data layer, cart, nav, helpers
   ---------------------------------------------------------
   StoreAPI is the single swap point for the backend phase:
   today it reads the static catalog and keeps orders in this
   browser; later the same functions will call the server.
   ========================================================= */
(() => {
  "use strict";
  const CFG = window.GIZZE_CONFIG;
  const CART_KEY = "gizze_cart_v1";
  const ORDERS_KEY = "gizze_orders_v1";

  const safeGet = (k, fallback) => {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  };
  const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  /* ---------------- API (swap for backend later) ---------------- */
  const StoreAPI = {
    async getProducts() { return window.GIZZE_PRODUCTS.slice(); },
    async getProduct(id) { return window.GIZZE_PRODUCTS.find((p) => p.id === id) || null; },
    async placeOrder(order) {
      const orders = safeGet(ORDERS_KEY, []);
      orders.unshift(order);
      safeSet(ORDERS_KEY, orders.slice(0, 50));
      return order;
    },
    async updateOrder(id, patch) {
      const orders = safeGet(ORDERS_KEY, []);
      const o = orders.find((x) => x.id === id);
      if (o) Object.assign(o, patch);
      safeSet(ORDERS_KEY, orders);
      return o;
    },
    async getOrder(id) { return safeGet(ORDERS_KEY, []).find((x) => x.id === id) || null; },
  };

  /* ---------------- money ---------------- */
  const inr = (n) => CFG.currency + Math.round(n).toLocaleString("en-IN");

  /* ---------------- cart ---------------- */
  const listeners = new Set();
  const Cart = {
    items() { return safeGet(CART_KEY, []); }, // [{id, qty}]
    save(items) { safeSet(CART_KEY, items); listeners.forEach((fn) => fn(items)); },
    add(id, qty = 1) {
      const p = productById(id); if (!p) return;
      const items = this.items();
      const row = items.find((i) => i.id === id);
      if (row) row.qty = Math.min(row.qty + qty, p.stock || 99);
      else items.push({ id, qty: Math.min(qty, p.stock || 99) });
      this.save(items);
    },
    setQty(id, qty) {
      let items = this.items();
      const p = productById(id);
      if (qty <= 0) items = items.filter((i) => i.id !== id);
      else { const r = items.find((i) => i.id === id); if (r) r.qty = Math.min(qty, (p && p.stock) || 99); }
      this.save(items);
    },
    remove(id) { this.save(this.items().filter((i) => i.id !== id)); },
    clear() { this.save([]); },
    count() { return this.items().reduce((s, i) => s + i.qty, 0); },
    lines() {
      return this.items()
        .map((i) => ({ ...i, product: productById(i.id) }))
        .filter((l) => l.product);
    },
    subtotal() { return this.lines().reduce((s, l) => s + l.product.price * l.qty, 0); },
    onChange(fn) { listeners.add(fn); },
  };
  function productById(id) { return window.GIZZE_PRODUCTS.find((p) => p.id === id); }

  // keep tabs in sync
  addEventListener("storage", (e) => { if (e.key === CART_KEY) listeners.forEach((fn) => fn(Cart.items())); });

  /* ---------------- product art ---------------- */
  function catOf(p) { return window.GIZZE_CATEGORIES.find((c) => c.id === p.category) || {}; }
  function productArt(p) {
    const c = catOf(p);
    if (p.image) return `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" />`;
    return `<svg viewBox="0 0 200 200" aria-hidden="true" style="color:${c.color || "#ff3cc7"}"><use href="#${c.icon || "i-bolt"}" /></svg>`;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg) {
    let el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-on"), 2200);
  }

  /* ---------------- nav (shared on store pages) ---------------- */
  function initNav() {
    const nav = document.querySelector("#nav");
    const burger = document.querySelector(".burger");
    const menu = document.querySelector("#mobileMenu");
    if (burger && menu) {
      const setMenu = (open) => {
        burger.setAttribute("aria-expanded", String(open));
        menu.classList.toggle("is-open", open);
        menu.setAttribute("aria-hidden", String(!open));
        document.body.style.overflow = open ? "hidden" : "";
      };
      burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
      menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
      addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));
    }
    const onScroll = () => nav && nav.classList.toggle("is-scrolled", scrollY > 20);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();

    const badge = () => document.querySelectorAll("[data-cart-count]").forEach((b) => {
      const n = Cart.count();
      b.textContent = n; b.hidden = n === 0;
    });
    Cart.onChange(badge); badge();
    document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  }

  /* ---------------- order helpers ---------------- */
  function newOrderId() {
    const d = new Date();
    const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `GZ${ymd}-${rnd}`;
  }
  function upiLink(amount, note) {
    if (!CFG.upiId) return "";
    const q = new URLSearchParams({ pa: CFG.upiId, pn: CFG.upiName, am: amount.toFixed(2), cu: "INR", tn: note });
    return `upi://pay?${q.toString()}`;
  }
  function orderWhatsApp(o) {
    const lines = [
      `*New order ${o.id}*`,
      ...o.items.map((i) => `• ${i.name}${i.variant ? " (" + i.variant + ")" : ""} × ${i.qty} = ${inr(i.price * i.qty)}`),
      `Subtotal: ${inr(o.subtotal)}`,
      o.deliveryFee ? `Delivery: ${inr(o.deliveryFee)}` : null,
      `*Total: ${inr(o.total)}*`,
      ``,
      `Payment: ${o.payment.method === "upi" ? "UPI" : o.fulfilment === "pickup" ? "Pay at pickup" : "Cash on delivery"}${o.payment.utr ? " · UTR " + o.payment.utr : ""}`,
      `${o.fulfilment === "pickup" ? "Pickup at arena" : "Deliver to"}: ${o.customer.name}, ${o.customer.phone}`,
      o.fulfilment === "delivery" ? `${o.customer.address}, ${o.customer.pincode}` : null,
      o.customer.notes ? `Note: ${o.customer.notes}` : null,
    ].filter((l) => l !== null);
    return `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(lines.join("\n"))}`;
  }

  window.Gizze = { CFG, StoreAPI, Cart, inr, esc, productArt, catOf, toast, initNav, newOrderId, upiLink, orderWhatsApp };
})();
