/* GIZZE · store catalogue */
(async () => {
  "use strict";
  const { db, inr, esc, $, $$, toast, Cart, art, initNav } = window.Gz;
  initNav();

  const grid = $("[data-grid]");
  const params = new URLSearchParams(location.search);
  let products = [], cats = [];

  grid.innerHTML = Array.from({ length: 8 }, () => `<div class="pcard pcard--skel"><div class="pcard__art"></div><div class="pcard__body"><span></span><span></span></div></div>`).join("");

  if (!db.live) return closed("The store opens soon. Meanwhile, WhatsApp us for controllers, headsets and accessories.");
  try {
    [products, cats] = await Promise.all([
      db.select("products", "select=id,slug,name,variant,description,price,mrp,stock,images,tags,arena_only,category_id,sort,created_at&order=sort.asc,created_at.desc"),
      db.select("categories", "select=id,name,sort&order=sort.asc"),
    ]);
  } catch (e) {
    return closed("Couldn't load the store. Check your connection and refresh.");
  }
  if (!products.length) return closed("New stock is on its way. WhatsApp us to check what's available today.");
  Cart.refresh(products);

  function closed(msg) {
    grid.innerHTML = "";
    $("[data-toolbar]").hidden = true;
    const e = $("[data-empty]");
    e.hidden = false;
    $("h2", e).textContent = "Store opening soon";
    $("p", e).textContent = msg;
    $("[data-reset]", e).hidden = true;
    $("[data-empty-wa]", e).hidden = false;
  }

  const catName = (id) => (cats.find((c) => c.id === id) || {}).name || "";
  const usedCats = cats.filter((c) => products.some((p) => p.category_id === c.id));
  const state = { cat: usedCats.some((c) => c.id === params.get("cat")) ? params.get("cat") : "all", q: "", sort: "featured" };

  /* ---------- categories ---------- */
  const catWrap = $("[data-cats]");
  catWrap.innerHTML = [{ id: "all", name: "All" }, ...usedCats].map((c) => {
    const n = c.id === "all" ? products.length : products.filter((p) => p.category_id === c.id).length;
    return `<button role="tab" data-cat="${esc(c.id)}" aria-selected="${c.id === state.cat}">${esc(c.name)} <small>${n}</small></button>`;
  }).join("");
  catWrap.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    state.cat = b.dataset.cat;
    $$("[data-cat]", catWrap).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    const u = new URL(location.href);
    state.cat === "all" ? u.searchParams.delete("cat") : u.searchParams.set("cat", state.cat);
    history.replaceState(null, "", u);
    render();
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
    render();
  });

  /* ---------- grid ---------- */
  const priceHTML = (p) => {
    const off = p.mrp && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    return `<span class="price">${inr(p.price)}</span>${off ? `<s class="mrp">${inr(p.mrp)}</s><span class="off">${off}% off</span>` : ""}`;
  };
  function card(p) {
    const out = p.stock <= 0;
    const tags = [
      (p.tags || []).includes("bestseller") ? `<span class="ptag ptag--hot">Bestseller</span>` : "",
      (p.tags || []).includes("new") ? `<span class="ptag ptag--new">New</span>` : "",
      p.arena_only ? `<span class="ptag">Arena pickup</span>` : "",
      !out && p.stock <= 3 ? `<span class="ptag ptag--low">Only ${p.stock} left</span>` : "",
    ].join("");
    return `
      <article class="pcard${out ? " is-out" : ""}" data-id="${p.id}">
        <button class="pcard__art" data-view aria-label="View ${esc(p.name)}">
          <span class="pcard__tags">${tags}</span>${art(p)}
        </button>
        <div class="pcard__body">
          <p class="pcard__cat">${esc(catName(p.category_id))}</p>
          <h3 class="pcard__name"><button data-view>${esc(p.name)}</button></h3>
          <p class="pcard__variant">${esc(p.variant || "")}</p>
          <div class="price-row">${priceHTML(p)}</div>
        </div>
        <button class="pcard__add" data-add ${out ? "disabled" : ""} aria-label="Add ${esc(p.name)} to cart">${out ? "Sold out" : "Add to cart"}</button>
      </article>`;
  }
  function render() {
    let list = products.filter((p) =>
      (state.cat === "all" || p.category_id === state.cat) &&
      (!state.q || `${p.name} ${p.variant} ${p.description} ${catName(p.category_id)}`.toLowerCase().includes(state.q)));
    const by = {
      "price-asc": (a, b) => a.price - b.price,
      "price-desc": (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name),
      featured: (a, b) => (b.stock > 0) - (a.stock > 0) || a.sort - b.sort,
    }[state.sort];
    list = list.slice().sort(by);
    grid.innerHTML = list.map(card).join("");
    $("[data-empty]").hidden = list.length > 0;
    $("[data-count]").textContent = `${list.length} item${list.length === 1 ? "" : "s"}`;
  }
  render();

  grid.addEventListener("click", (e) => {
    const el = e.target.closest("[data-id]"); if (!el) return;
    const p = products.find((x) => x.id === el.dataset.id);
    if (e.target.closest("[data-add]")) {
      Cart.add(p, 1);
      toast(`${p.name} added to cart`);
    } else if (e.target.closest("[data-view]")) openProduct(p);
  });

  /* ---------- product dialog ---------- */
  const dlg = $("[data-pmodal]");
  let current = null, qty = 1, imgIdx = 0;
  function drawImages() {
    const imgs = current.images || [];
    $("[data-pm-art]").innerHTML = art({ ...current, images: imgs.length ? [imgs[imgIdx]] : [] }) +
      (imgs.length > 1 ? `<div class="pmodal__thumbs">${imgs.map((src, i) =>
        `<button data-img="${i}" aria-label="Photo ${i + 1}" aria-pressed="${i === imgIdx}">${art({ name: current.name, images: [src] })}</button>`).join("")}</div>` : "");
  }
  function openProduct(p) {
    current = p; qty = 1; imgIdx = 0;
    drawImages();
    $("[data-pm-cat]").textContent = catName(p.category_id);
    $("[data-pm-title]").textContent = p.name;
    $("[data-pm-variant]").textContent = p.variant || "";
    $("[data-pm-price]").innerHTML = priceHTML(p);
    $("[data-pm-desc]").textContent = p.description || "";
    const flag = $("[data-pm-flag]");
    flag.hidden = !p.arena_only;
    flag.textContent = "Pickup at the arena only.";
    $("[data-pm-stock]").textContent = p.stock <= 0 ? "Sold out" : p.stock <= 3 ? `Only ${p.stock} left` : "In stock";
    $("[data-pm-add]").disabled = p.stock <= 0;
    $("[data-qty-val]").textContent = qty;
    if (!dlg.open) dlg.showModal();
    const u = new URL(location.href); u.searchParams.set("p", p.slug); history.replaceState(null, "", u);
  }
  dlg.addEventListener("close", () => { const u = new URL(location.href); u.searchParams.delete("p"); history.replaceState(null, "", u); });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-close]")) return dlg.close();
    const t = e.target.closest("[data-img]");
    if (t) { imgIdx = +t.dataset.img; drawImages(); }
  });
  $("[data-pm-qty]").addEventListener("click", (e) => {
    const b = e.target.closest("[data-step]"); if (!b || !current) return;
    qty = Math.max(1, Math.min(qty + +b.dataset.step, current.stock || 1));
    $("[data-qty-val]").textContent = qty;
  });
  $("[data-pm-add]").addEventListener("click", () => { if (!current) return; Cart.add(current, qty); dlg.close(); openCart(); });
  const deep = params.get("p") && products.find((x) => x.slug === params.get("p") || x.id === params.get("p"));
  if (deep) openProduct(deep);

  /* ---------- cart drawer ---------- */
  const drawer = $("[data-drawer]");
  const scrim = $(".drawer-scrim");
  function openCart() {
    renderCart();
    scrim.hidden = false;
    requestAnimationFrame(() => { drawer.classList.add("is-open"); scrim.classList.add("is-on"); });
    drawer.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("menu-open");
    setTimeout(() => { const f = drawer.querySelector("button, a"); f && f.focus(); }, 50);
  }
  function closeCart() {
    drawer.classList.remove("is-open"); scrim.classList.remove("is-on");
    drawer.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("menu-open");
    setTimeout(() => (scrim.hidden = true), 350);
  }
  $$("[data-open-cart]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); openCart(); }));
  document.addEventListener("click", (e) => { if (e.target.closest("[data-close-cart]")) closeCart(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer.classList.contains("is-open")) closeCart(); });

  function renderCart() {
    const items = Cart.items();
    $("[data-lines]").innerHTML = items.map((l) => `
      <div class="line" data-line="${l.id}">
        <div class="line__art">${art({ name: l.p.name, images: l.p.image ? [l.p.image] : [] })}</div>
        <div class="line__info">
          <p class="line__name">${esc(l.p.name)}</p>
          <p class="line__variant">${esc(l.p.variant)}</p>
          <div class="qty qty--sm">
            <button data-lstep="-1" aria-label="Decrease">−</button><output>${l.qty}</output><button data-lstep="1" aria-label="Increase">+</button>
          </div>
        </div>
        <div class="line__right"><b>${inr(l.p.price * l.qty)}</b><button class="line__rm" data-rm>Remove</button></div>
      </div>`).join("");
    const empty = items.length === 0;
    $("[data-cart-empty]").hidden = !empty;
    $("[data-cart-foot]").hidden = empty;
    $("[data-subtotal]").textContent = inr(Cart.subtotal());
    $("[data-arena-note]").hidden = !Cart.arenaOnly();
  }
  $("[data-lines]").addEventListener("click", (e) => {
    const line = e.target.closest("[data-line]"); if (!line) return;
    const row = Cart.items().find((i) => i.id === line.dataset.line);
    if (e.target.closest("[data-rm]")) Cart.remove(row.id);
    const st = e.target.closest("[data-lstep]");
    if (st && row) Cart.setQty(row.id, row.qty + +st.dataset.lstep);
  });

  const sticky = $("[data-cartbar]");
  const syncSticky = () => {
    const n = Cart.count();
    sticky.hidden = n === 0;
    $("[data-sticky-total]").textContent = `${inr(Cart.subtotal())} · ${n} item${n === 1 ? "" : "s"}`;
  };
  Cart.onChange(() => { renderCart(); syncSticky(); });
  syncSticky();
})();
