/* GIZZE STORE · catalog page */
(async () => {
  "use strict";
  const { StoreAPI, Cart, inr, esc, productArt, catOf, toast, initNav } = window.Gizze;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  initNav();
  const products = await StoreAPI.getProducts();
  const params = new URLSearchParams(location.search);
  const cats = window.GIZZE_CATEGORIES;
  const state = {
    cat: cats.some((c) => c.id === params.get("cat")) ? params.get("cat") : "all",
    q: "",
    sort: "featured",
  };

  if (products.some((p) => p.sample)) $("[data-sample-note]").hidden = false;

  /* ---------- categories ---------- */
  const catWrap = $("[data-cats]");
  catWrap.innerHTML = cats.map((c) => {
    const n = c.id === "all" ? products.length : products.filter((p) => p.category === c.id).length;
    return `<button role="tab" class="chipbtn" data-cat="${c.id}" aria-selected="${c.id === state.cat}">${esc(c.name)}<small>${n}</small></button>`;
  }).join("");
  catWrap.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    state.cat = b.dataset.cat;
    $$("[data-cat]", catWrap).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    syncUrl(); render();
  });

  let qTimer;
  $("[data-search]").addEventListener("input", (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); render(); }, 120);
  });
  $("[data-sort]").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  $("[data-reset]").addEventListener("click", () => {
    state.cat = "all"; state.q = ""; $("[data-search]").value = "";
    $$("[data-cat]", catWrap).forEach((x) => x.setAttribute("aria-selected", String(x.dataset.cat === "all")));
    syncUrl(); render();
  });

  function syncUrl() {
    const u = new URL(location.href);
    state.cat === "all" ? u.searchParams.delete("cat") : u.searchParams.set("cat", state.cat);
    history.replaceState(null, "", u);
  }

  /* ---------- grid ---------- */
  const grid = $("[data-grid]");
  function priceHTML(p) {
    const off = p.mrp && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    return `<span class="price">${inr(p.price)}</span>${off ? `<s class="mrp">${inr(p.mrp)}</s><span class="off">${off}% off</span>` : ""}`;
  }
  function card(p, i) {
    const c = catOf(p);
    const out = p.stock <= 0;
    const tags = [
      p.tags.includes("bestseller") ? `<span class="ptag ptag--hot">Bestseller</span>` : "",
      p.tags.includes("new") ? `<span class="ptag ptag--new">New</span>` : "",
      p.arenaOnly ? `<span class="ptag">Arena pickup</span>` : "",
    ].join("");
    return `
      <article class="pcard${out ? " is-out" : ""}" style="--i:${i};--accent:${c.color}" data-id="${p.id}">
        <button class="pcard__art" data-view aria-label="View ${esc(p.name)}">
          <span class="pcard__tags">${tags}</span>
          ${productArt(p)}
        </button>
        <div class="pcard__body">
          <p class="pcard__cat">${esc(c.name || "")}</p>
          <h3 class="pcard__name"><button data-view>${esc(p.name)}</button></h3>
          <p class="pcard__variant">${esc(p.variant || "")}</p>
          <div class="price-row">${priceHTML(p)}</div>
        </div>
        <button class="pcard__add" data-add ${out ? "disabled" : ""} aria-label="Add ${esc(p.name)} to cart">
          ${out ? "Sold out" : `<span>Add</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`}
        </button>
      </article>`;
  }

  function render() {
    let list = products.filter((p) =>
      (state.cat === "all" || p.category === state.cat) &&
      (!state.q || `${p.name} ${p.variant} ${p.desc} ${p.category}`.toLowerCase().includes(state.q))
    );
    const by = {
      "price-asc": (a, b) => a.price - b.price,
      "price-desc": (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name),
      featured: (a, b) => (b.tags.includes("bestseller") - a.tags.includes("bestseller")),
    }[state.sort];
    list = list.slice().sort(by);
    grid.innerHTML = list.map(card).join("");
    $("[data-empty]").hidden = list.length > 0;
    $("[data-count]").textContent = `${list.length} item${list.length === 1 ? "" : "s"}`;
  }
  render();

  grid.addEventListener("click", (e) => {
    const art = e.target.closest("[data-id]"); if (!art) return;
    const id = art.dataset.id;
    if (e.target.closest("[data-add]")) {
      Cart.add(id, 1);
      const p = products.find((x) => x.id === id);
      toast(`${p.name} added to cart`);
      const btn = e.target.closest("[data-add]");
      btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop");
    } else if (e.target.closest("[data-view]")) openProduct(id);
  });

  /* ---------- product modal ---------- */
  const dlg = $("[data-pmodal]");
  let current = null, qty = 1;
  function openProduct(id) {
    const p = products.find((x) => x.id === id); if (!p) return;
    current = p; qty = 1;
    const c = catOf(p);
    dlg.style.setProperty("--accent", c.color);
    $("[data-pm-art]").innerHTML = productArt(p);
    $("[data-pm-cat]").textContent = c.name || "";
    $("[data-pm-title]").textContent = p.name;
    $("[data-pm-variant]").textContent = p.variant || "";
    $("[data-pm-price]").innerHTML = priceHTML(p);
    $("[data-pm-desc]").textContent = p.desc || "";
    const flag = $("[data-pm-flag]");
    flag.hidden = !p.arenaOnly;
    flag.textContent = p.arenaOnly ? "Available for pickup at the arena only." : "";
    $("[data-pm-stock]").textContent = p.stock <= 0 ? "Sold out" : p.stock <= 5 ? `Only ${p.stock} left` : "In stock";
    $("[data-pm-add]").disabled = p.stock <= 0;
    $("[data-qty-val]").textContent = qty;
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    const u = new URL(location.href); u.searchParams.set("p", id); history.replaceState(null, "", u);
  }
  function closeProduct() {
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener("close", () => {
    const u = new URL(location.href); u.searchParams.delete("p"); history.replaceState(null, "", u);
  });
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close]")) closeProduct(); });
  $("[data-pm-qty]").addEventListener("click", (e) => {
    const b = e.target.closest("[data-step]"); if (!b || !current) return;
    qty = Math.max(1, Math.min(qty + +b.dataset.step, current.stock || 99));
    $("[data-qty-val]").textContent = qty;
  });
  $("[data-pm-add]").addEventListener("click", () => {
    if (!current) return;
    Cart.add(current.id, qty);
    closeProduct();
    openCart();
  });
  if (params.get("p")) openProduct(params.get("p"));

  /* ---------- cart drawer ---------- */
  const drawer = $("[data-drawer]");
  const scrim = $(".drawer-scrim");
  function openCart() {
    renderCart();
    scrim.hidden = false;
    requestAnimationFrame(() => { drawer.classList.add("is-open"); scrim.classList.add("is-on"); });
    drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    setTimeout(() => { const f = drawer.querySelector("button, a"); f && f.focus(); }, 50);
  }
  function closeCart() {
    drawer.classList.remove("is-open"); scrim.classList.remove("is-on");
    drawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    setTimeout(() => (scrim.hidden = true), 400);
  }
  $$("[data-open-cart]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); openCart(); }));
  document.addEventListener("click", (e) => { if (e.target.closest("[data-close-cart]")) closeCart(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer.classList.contains("is-open")) closeCart(); });

  function renderCart() {
    const lines = Cart.lines();
    $("[data-lines]").innerHTML = lines.map((l) => `
      <div class="line" data-line="${l.id}" style="--accent:${catOf(l.product).color}">
        <div class="line__art">${productArt(l.product)}</div>
        <div class="line__info">
          <p class="line__name">${esc(l.product.name)}</p>
          <p class="line__variant">${esc(l.product.variant || "")}</p>
          <div class="qty qty--sm">
            <button data-lstep="-1" aria-label="Decrease">−</button>
            <output>${l.qty}</output>
            <button data-lstep="1" aria-label="Increase">+</button>
          </div>
        </div>
        <div class="line__right">
          <b>${inr(l.product.price * l.qty)}</b>
          <button class="line__rm" data-rm aria-label="Remove ${esc(l.product.name)}">Remove</button>
        </div>
      </div>`).join("");
    const empty = lines.length === 0;
    $("[data-cart-empty]").hidden = !empty;
    $("[data-cart-foot]").hidden = empty;
    $("[data-subtotal]").textContent = inr(Cart.subtotal());
    $("[data-arena-note]").hidden = !lines.some((l) => l.product.arenaOnly);
  }
  $("[data-lines]").addEventListener("click", (e) => {
    const line = e.target.closest("[data-line]"); if (!line) return;
    const id = line.dataset.line;
    const row = Cart.items().find((i) => i.id === id);
    if (e.target.closest("[data-rm]")) Cart.remove(id);
    const st = e.target.closest("[data-lstep]");
    if (st && row) Cart.setQty(id, row.qty + +st.dataset.lstep);
  });

  const sticky = $(".sticky-cta--cart");
  const syncSticky = () => {
    const n = Cart.count();
    sticky.hidden = n === 0;
    $("[data-sticky-total]").textContent = `${inr(Cart.subtotal())} · ${n} item${n === 1 ? "" : "s"}`;
    sticky.classList.toggle("is-on", n > 0);
  };
  Cart.onChange(() => { renderCart(); syncSticky(); });
  syncSticky();
})();
