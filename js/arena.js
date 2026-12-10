/* =========================================================
   GIZZE · Arena (staff back office)
   Supabase Auth + row policies decide what a login can touch;
   this file only draws screens. See sql/schema.sql.
   ========================================================= */
(() => {
  "use strict";
  const { G, inr, esc, $, $$, mins, fmtTime, fmtDay, istDate, toast, wa } = window.Gz;

  if (!G.SUPA_URL || !G.SUPA_KEY || !window.supabase) { $("[data-offline]").hidden = false; return; }
  const sb = window.supabase.createClient(G.SUPA_URL, G.SUPA_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });

  let me = null;           // { email, name, role }
  let cache = { stations: [], cats: [] };
  const viewport = $("[data-viewport]");
  const actions = $("[data-actions]");

  /* ---------------- small helpers ---------------- */
  const run = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const fail = (e) => { console.error(e); toast(e.message || String(e), "error"); };
  const dayStart = (d) => `${d}T00:00:00+05:30`;
  const addDays = (d, n) => istDate(new Date(new Date(d + "T12:00:00+05:30").getTime() + n * 864e5));
  const when = (iso) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60) || "item";
  const imgUrl = (path) => (!path ? "" : /^https?:/.test(path) ? path : `${G.SUPA_URL}/storage/v1/object/public/products/${path}`);
  const thumb = (p) => (p.images && p.images[0])
    ? `<img src="${esc(imgUrl(p.images[0]))}" alt="" loading="lazy" />`
    : `<span class="mono">${esc((p.name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase())}</span>`;
  const empty = (msg) => `<div class="blank">${msg}</div>`;
  const STATUS = {
    booked: ["Booked", "blue"], checked_in: ["Playing", "gold"], done: ["Done", "green"], no_show: ["No-show", "red"], cancelled: ["Cancelled", "muted"],
    new: ["New", "gold"], confirmed: ["Confirmed", "blue"], packed: ["Packed", "blue"], out: ["Out for delivery", "blue"],
  };
  const chip = (s) => { const [l, c] = STATUS[s] || [s, "muted"]; return `<span class="chip chip--${c}">${l}</span>`; };

  /* ---------------- sheet (dialog) ---------------- */
  const sheet = $("[data-sheet]");
  let sheetSubmit = null;
  function openSheet({ title, body, foot, onSubmit, wide }) {
    $("[data-sheet-title]").textContent = title;
    $("[data-sheet-body]").innerHTML = body;
    $("[data-sheet-foot]").innerHTML = foot || "";
    sheet.classList.toggle("sheet--wide", !!wide);
    sheetSubmit = onSubmit || null;
    sheet.showModal();
    const first = $("input:not([type=hidden]):not([type=file]), select, textarea", sheet);
    first && setTimeout(() => first.focus(), 30);
    return $("[data-sheet-body]");
  }
  const closeSheet = () => sheet.open && sheet.close();
  $("[data-sheet-close]").addEventListener("click", closeSheet);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
  $("[data-sheet-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sheetSubmit) return;
    const btn = $("[data-sheet-foot] [type=submit]");
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = "Saving…"; }
    try { const keep = await sheetSubmit(e.target); if (keep !== true) closeSheet(); }
    catch (err) { fail(err); }
    finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; } }
  });
  const confirmBox = (msg) => window.confirm(msg);

  /* =========================================================
     AUTH
     ========================================================= */
  const loginEl = $("[data-login]");
  const loginForm = $("[data-login-form]");
  const loginErr = $("[data-login-err]");
  let mode = "signin";
  function setMode(m) {
    mode = m;
    $("[data-login-sub]").textContent = { signin: "Staff sign in", setup: "Set a password for your staff email", reset: "We'll email you a reset link" }[m];
    $("[data-login-btn]").textContent = { signin: "Sign in", setup: "Create password", reset: "Send reset link" }[m];
    loginForm.password.closest(".field").hidden = m === "reset";
    loginForm.password.autocomplete = m === "setup" ? "new-password" : "current-password";
    $$("[data-mode]").forEach((b) => { b.hidden = b.dataset.mode === m; });
    if (m !== "signin" && !$('[data-mode="signin"]')) {
      $(".login__links").insertAdjacentHTML("afterbegin", `<button type="button" data-mode="signin">Back to sign in</button>`);
    }
    $$("[data-mode]").forEach((b) => { b.hidden = b.dataset.mode === m; });
    loginErr.hidden = true;
  }
  $(".login__links").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); });
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginErr.hidden = true;
    const email = loginForm.email.value.trim().toLowerCase();
    const password = loginForm.password.value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return showErr("Enter your email.");
    if (mode !== "reset" && password.length < 6) return showErr("Password must be at least 6 characters.");
    const btn = $("[data-login-btn]"); btn.disabled = true;
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error(/invalid/i.test(error.message) ? "Wrong email or password." : error.message);
      } else if (mode === "setup") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } });
        if (error) throw error;
        if (!data.session) { showErr("Check your inbox and click the confirmation link, then sign in here.", true); setMode("signin"); }
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
        if (error) throw error;
        showErr("If that email is on the staff list, a reset link is on its way.", true);
      }
    } catch (err) { showErr(err.message); }
    finally { btn.disabled = false; }
  });
  function showErr(msg, ok) { loginErr.textContent = msg; loginErr.classList.toggle("is-ok", !!ok); loginErr.hidden = false; }

  async function boot(session) {
    if (!session) { me = null; $("[data-app]").hidden = true; loginEl.hidden = false; return; }
    const email = session.user.email.toLowerCase();
    const rows = await run(sb.from("staff").select("email,name,role").eq("email", email)).catch(() => []);
    if (!rows.length) {
      await sb.auth.signOut();
      loginEl.hidden = false;
      showErr(`${email} isn't on the staff list. Ask the owner to add you in Settings.`);
      return;
    }
    me = rows[0];
    $("[data-me]").textContent = me.email;
    loginEl.hidden = true;
    $("[data-app]").hidden = false;
    cache.stations = await run(sb.from("stations").select("*").order("sort").order("id")).catch(() => []);
    cache.cats = await run(sb.from("categories").select("*").order("sort")).catch(() => []);
    const hrs = await run(sb.from("settings").select("key,value").in("key", ["open_time", "close_time"])).catch(() => []);
    hrs.forEach((r) => (cache[r.key] = r.value));
    route();
    badges();
  }
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") return newPassword();
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") setTimeout(() => boot(session), 0);
  });
  $("[data-signout]").addEventListener("click", () => sb.auth.signOut());

  function newPassword() {
    openSheet({
      title: "Set a new password",
      body: `<label class="field"><span>New password</span><input name="pw" type="password" minlength="8" autocomplete="new-password" required /></label>`,
      foot: `<button class="btn" type="submit">Save password</button>`,
      onSubmit: async (f) => {
        if (f.pw.value.length < 8) throw new Error("Use at least 8 characters.");
        await run(sb.auth.updateUser({ password: f.pw.value }));
        toast("Password updated");
      },
    });
  }

  /* =========================================================
     ROUTER
     ========================================================= */
  const VIEWS = { dash: ["Dashboard", dash], bookings: ["Bookings", bookings], orders: ["Orders", orders], products: ["Products", products], inventory: ["Inventory", inventory], categories: ["Categories", categories], settings: ["Settings", settings] };
  async function route() {
    if (!me) return;
    const key = (location.hash.slice(1).split("?")[0]) || "dash";
    const [title, fn] = VIEWS[key] || VIEWS.dash;
    $("[data-title]").textContent = title;
    $$("[data-view]").forEach((a) => a.classList.toggle("is-on", a.dataset.view === key));
    actions.innerHTML = "";
    viewport.onclick = null;
    viewport.innerHTML = `<div class="loading">Loading…</div>`;
    try { await fn(); } catch (e) { viewport.innerHTML = empty(`Couldn't load this page. ${esc(e.message)}`); fail(e); }
  }
  addEventListener("hashchange", route);

  async function badges() {
    if (!me) return;
    try {
      const [{ count }, prods] = await Promise.all([
        sb.from("orders").select("id", { count: "exact", head: true }).eq("status", "new"),
        run(sb.from("products").select("stock,low_stock,active")),
      ]);
      const n = $("[data-new-orders]"); n.hidden = !count; n.textContent = count || "";
      const low = prods.filter((p) => p.active && p.stock <= p.low_stock).length;
      const l = $("[data-low]"); l.hidden = !low; l.textContent = low || "";
    } catch {}
  }
  setInterval(() => document.visibilityState === "visible" && badges(), 45000);

  /* =========================================================
     DASHBOARD
     ========================================================= */
  async function dash() {
    const today = istDate();
    const from7 = addDays(today, -6);
    const [bk, od, prods] = await Promise.all([
      run(sb.from("bookings").select("*").gte("starts_at", dayStart(from7)).lt("starts_at", dayStart(addDays(today, 1))).order("starts_at")),
      run(sb.from("orders").select("id,created_at,status,total,name,payment_method,payment_status,fulfilment").gte("created_at", dayStart(from7)).order("created_at", { ascending: false })),
      run(sb.from("products").select("id,name,variant,stock,low_stock,images,active").eq("active", true).order("stock")),
    ]);
    const live = (b) => b.status !== "cancelled" && b.status !== "no_show";
    const bToday = bk.filter((b) => istDate(b.starts_at) === today && live(b));
    const oToday = od.filter((o) => istDate(o.created_at) === today && o.status !== "cancelled");
    const newOrders = od.filter((o) => o.status === "new");
    const low = prods.filter((p) => p.stock <= p.low_stock);
    const upcoming = bToday.filter((b) => new Date(b.ends_at) > Date.now() && b.status !== "done").slice(0, 8);

    const days = Array.from({ length: 7 }, (_, i) => addDays(from7, i));
    const series = days.map((d) => ({
      d,
      slots: bk.filter((b) => istDate(b.starts_at) === d && live(b)).reduce((s, b) => s + b.amount, 0),
      shop: od.filter((o) => istDate(o.created_at) === d && o.status !== "cancelled").reduce((s, o) => s + o.total, 0),
    }));
    const max = Math.max(1, ...series.map((x) => x.slots + x.shop));

    actions.innerHTML = `<a class="btn btn--sm" href="#bookings?walkin">+ Walk-in</a>`;
    viewport.innerHTML = `
      <div class="kpis">
        <div class="kpi"><small>Bookings today</small><b>${bToday.length}</b><span>${inr(bToday.reduce((s, b) => s + b.amount, 0))} expected</span></div>
        <div class="kpi"><small>Store orders today</small><b>${oToday.length}</b><span>${inr(oToday.reduce((s, o) => s + o.total, 0))}</span></div>
        <a class="kpi kpi--link${newOrders.length ? " kpi--hot" : ""}" href="#orders"><small>Orders to confirm</small><b>${newOrders.length}</b><span>Open orders →</span></a>
        <a class="kpi kpi--link${low.length ? " kpi--warn" : ""}" href="#inventory"><small>Low stock</small><b>${low.length}</b><span>Restock →</span></a>
      </div>
      <div class="cols">
        <section class="card">
          <header class="card__head"><h2>Next up today</h2><a href="#bookings">All bookings →</a></header>
          ${upcoming.length ? `<div class="rows">${upcoming.map(bookingRow).join("")}</div>` : empty("No more bookings today.")}
        </section>
        <section class="card">
          <header class="card__head"><h2>Last 7 days</h2><span class="legend"><i class="lg lg--gold"></i>Slots <i class="lg lg--blue"></i>Store</span></header>
          <div class="bars">${series.map((x) => `
            <div class="bar" title="${fmtDay(x.d + "T12:00:00+05:30")}: slots ${inr(x.slots)}, store ${inr(x.shop)}">
              <div class="bar__stack"><i class="bar--blue" style="height:${(x.shop / max) * 100}%"></i><i class="bar--gold" style="height:${(x.slots / max) * 100}%"></i></div>
              <b>${x.slots + x.shop ? inr(x.slots + x.shop) : "–"}</b>
              <small>${new Date(x.d + "T12:00:00+05:30").toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</small>
            </div>`).join("")}</div>
          <p class="muted small">7-day total: <b>${inr(series.reduce((s, x) => s + x.slots + x.shop, 0))}</b> · slots ${inr(series.reduce((s, x) => s + x.slots, 0))} · store ${inr(series.reduce((s, x) => s + x.shop, 0))}</p>
        </section>
        <section class="card">
          <header class="card__head"><h2>New orders</h2><a href="#orders">All orders →</a></header>
          ${newOrders.length ? `<div class="rows">${newOrders.slice(0, 6).map((o) => `
            <a class="row" href="#orders?id=${o.id}"><div><b>${esc(o.name)}</b><small>${o.id} · ${when(o.created_at)}</small></div><div class="row__end"><b>${inr(o.total)}</b><small>${o.fulfilment === "pickup" ? "Pickup" : "Delivery"} · ${o.payment_method.toUpperCase()}</small></div></a>`).join("")}</div>` : empty("All caught up.")}
        </section>
        <section class="card">
          <header class="card__head"><h2>Running low</h2><a href="#inventory">Inventory →</a></header>
          ${low.length ? `<div class="rows">${low.slice(0, 6).map((p) => `
            <div class="row"><div class="row__img">${thumb(p)}</div><div><b>${esc(p.name)}</b><small>${esc(p.variant || "")}</small></div><div class="row__end"><b class="${p.stock ? "warn" : "bad"}">${p.stock} left</b></div></div>`).join("")}</div>` : empty("Stock looks healthy.")}
        </section>
      </div>`;
  }

  /* =========================================================
     BOOKINGS
     ========================================================= */
  let bkDate = null;
  function bookingRow(b) {
    const st = cache.stations.find((s) => s.id === b.station_id);
    return `
      <div class="row row--bk" data-bk="${b.id}">
        <div class="row__time"><b>${fmtTime(b.starts_at)}</b><small>${fmtTime(b.ends_at)}</small></div>
        <div><b>${esc(b.name)}</b><small>${esc(st ? st.name : b.console)} · ${b.players}p · ${mins(b.minutes)}${b.source !== "web" ? " · " + b.source : ""}</small>${b.notes ? `<small class="note">${esc(b.notes)}</small>` : ""}</div>
        <div class="row__end"><b>${inr(b.amount)}</b>${chip(b.status)}</div>
      </div>`;
  }
  async function bookings() {
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    bkDate = bkDate || istDate();
    const today = istDate();
    const list = await run(sb.from("bookings").select("*").gte("starts_at", dayStart(bkDate)).lt("starts_at", dayStart(addDays(bkDate, 1))).order("starts_at"));
    actions.innerHTML = `<button class="btn btn--sm" data-walkin>+ Walk-in</button>`;
    const active = cache.stations.filter((s) => s.active);
    const live = list.filter((b) => !["cancelled", "no_show"].includes(b.status));
    viewport.innerHTML = `
      <div class="daybar">
        <button class="icon-btn" data-day="-1" aria-label="Previous day">‹</button>
        <input type="date" value="${bkDate}" data-date />
        <button class="icon-btn" data-day="1" aria-label="Next day">›</button>
        ${bkDate !== today ? `<button class="btn btn--sm btn--ghost" data-day="0">Today</button>` : ""}
        <span class="muted">${live.length} booking${live.length === 1 ? "" : "s"} · ${inr(live.reduce((s, b) => s + b.amount, 0))}</span>
      </div>
      ${timeline(list, active)}
      <div class="stations">${active.map((s) => {
        const mine = list.filter((b) => b.station_id === s.id);
        return `<section class="card"><header class="card__head"><h2>${esc(s.name)}</h2><span class="muted">${mine.filter((b) => !["cancelled", "no_show"].includes(b.status)).length} booked</span></header>
          ${mine.length ? `<div class="rows">${mine.map(bookingRow).join("")}</div>` : empty("Free all day.")}</section>`;
      }).join("") || empty("No stations yet. Add them in Settings.")}</div>`;

    viewport.onclick = (e) => {
      const d = e.target.closest("[data-day]");
      if (d) { bkDate = +d.dataset.day === 0 ? today : addDays(bkDate, +d.dataset.day); return bookings(); }
      const r = e.target.closest("[data-bk]");
      if (r) bookingSheet(list.find((b) => b.id === r.dataset.bk));
    };
    $("[data-date]").onchange = (e) => { if (e.target.value) { bkDate = e.target.value; bookings(); } };
    $("[data-walkin]").onclick = () => walkIn();
    if (params.has("walkin")) { history.replaceState(null, "", "#bookings"); walkIn(); }
  }

  function timeline(list, stations) {
    const toMin = (t, d) => { const [h, m] = String(t || d).split(":").map(Number); return h * 60 + (m || 0); };
    const open = Math.floor(toMin(cache.open_time, "10:00") / 60) * 60, close = Math.ceil(toMin(cache.close_time, "23:00") / 60) * 60;
    const span = close - open;
    const pos = (iso) => {
      const t = new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).split(":").map(Number);
      return Math.max(0, Math.min(100, ((t[0] * 60 + t[1] - open) / span) * 100));
    };
    const hours = Array.from({ length: (close - open) / 60 + 1 }, (_, i) => open / 60 + i);
    const nowPct = istDate() === bkDate ? pos(new Date().toISOString()) : -1;
    return `<div class="tl" aria-hidden="true">
      <div class="tl__hours">${hours.map((h) => `<span style="left:${((h * 60 - open) / span) * 100}%">${h % 12 || 12}${h < 12 ? "a" : "p"}</span>`).join("")}</div>
      ${stations.map((s) => `<div class="tl__row"><b>${esc(s.name)}</b><div class="tl__track">${list.filter((b) => b.station_id === s.id && !["cancelled", "no_show"].includes(b.status)).map((b) =>
        `<i class="tl__blk tl__blk--${b.status}" style="left:${pos(b.starts_at)}%;width:${Math.max(1, pos(b.ends_at) - pos(b.starts_at))}%" title="${esc(b.name)} ${fmtTime(b.starts_at)}–${fmtTime(b.ends_at)}"></i>`).join("")}
        ${nowPct >= 0 ? `<i class="tl__now" style="left:${nowPct}%"></i>` : ""}</div></div>`).join("")}
    </div>`;
  }

  function bookingSheet(b) {
    const st = cache.stations.find((s) => s.id === b.station_id);
    const next = { booked: ["checked_in", "no_show", "cancelled"], checked_in: ["done"], done: [], no_show: ["booked"], cancelled: ["booked"] }[b.status] || [];
    const label = { checked_in: "Check in", done: "Mark done", no_show: "No-show", cancelled: "Cancel booking", booked: "Restore" };
    openSheet({
      title: `Booking ${b.id}`,
      body: `
        <dl class="dl">
          <div><dt>Status</dt><dd>${chip(b.status)}</dd></div>
          <div><dt>Customer</dt><dd>${esc(b.name)}${b.phone ? `<br><a href="tel:+91${esc(b.phone)}">${esc(b.phone)}</a>` : ""}</dd></div>
          <div><dt>Station</dt><dd>${esc(st ? st.name : b.console)}</dd></div>
          <div><dt>Time</dt><dd>${fmtDay(b.starts_at)}, ${fmtTime(b.starts_at)} – ${fmtTime(b.ends_at)}</dd></div>
          <div><dt>Players</dt><dd>${b.players} · ${mins(b.minutes)}</dd></div>
          <div><dt>Amount</dt><dd><b>${inr(b.amount)}</b></dd></div>
          ${b.notes ? `<div><dt>Note</dt><dd>${esc(b.notes)}</dd></div>` : ""}
          <div><dt>Booked</dt><dd>${when(b.created_at)} · ${b.source}</dd></div>
        </dl>
        ${b.phone ? `<a class="btn btn--wa btn--sm" target="_blank" rel="noopener" href="${wa(`Hi ${b.name}, this is Gizze Gaming Arena about your booking ${b.id} (${fmtDay(b.starts_at)}, ${fmtTime(b.starts_at)}).`, "91" + b.phone)}">WhatsApp customer</a>` : ""}`,
      foot: next.map((s) => `<button type="button" class="btn btn--sm ${s === "cancelled" || s === "no_show" ? "btn--ghost" : ""}" data-set="${s}">${label[s]}</button>`).join(""),
    });
    $("[data-sheet-foot]").onclick = async (e) => {
      const s = e.target.closest("[data-set]"); if (!s) return;
      if (s.dataset.set === "cancelled" && !confirmBox("Cancel this booking? The station becomes free again.")) return;
      try {
        await run(sb.from("bookings").update({ status: s.dataset.set }).eq("id", b.id));
        toast(`${label[s.dataset.set]}: ${b.name}`); closeSheet(); bookings();
      } catch (err) { fail(err.code === "23P01" ? new Error("That station is taken at this time now.") : err); }
    };
  }

  function walkIn() {
    const nowLocal = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
    const [h, m] = nowLocal.split(":").map(Number);
    const rounded = `${String(h).padStart(2, "0")}:${String(Math.floor(m / 5) * 5).padStart(2, "0")}`;
    const opts = (arr, cur, fmt) => arr.map((v) => `<option value="${v}" ${v === cur ? "selected" : ""}>${fmt(v)}</option>`).join("");
    openSheet({
      title: "New booking",
      body: `
        <div class="grid2">
          <label class="field"><span>Console</span><select name="console">${Object.entries(G.CONSOLES).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join("")}</select></label>
          <label class="field"><span>Station</span><select name="station"><option value="">Any free</option></select></label>
          <label class="field"><span>Players</span><select name="players"></select></label>
          <label class="field"><span>Duration</span><select name="minutes"></select></label>
          <label class="field"><span>Date</span><input name="date" type="date" value="${bkDate || istDate()}" required /></label>
          <label class="field"><span>Start</span><input name="time" type="time" value="${rounded}" step="300" required /></label>
          <label class="field"><span>Name</span><input name="name" value="Walk-in" required maxlength="60" /></label>
          <label class="field"><span>Phone <small>(optional)</small></span><input name="phone" type="tel" inputmode="numeric" maxlength="10" /></label>
          <label class="field"><span>Source</span><select name="source"><option value="walkin">Walk-in</option><option value="phone">Phone / WhatsApp</option></select></label>
        </div>
        <p class="price-line" data-wprice></p>`,
      foot: `<button class="btn" type="submit">Save booking</button>`,
      onSubmit: async (f) => {
        const c = f.console.value, p = +f.players.value, mn = +f.minutes.value;
        const r = G.RATES[`${c}:${mn}:${p}`];
        const start = new Date(`${f.date.value}T${f.time.value}:00+05:30`);
        const end = new Date(start.getTime() + (mn + r.bonus) * 60000);
        const phone = f.phone.value.replace(/\D/g, "").slice(-10);
        const pool = f.station.value ? [+f.station.value] : cache.stations.filter((s) => s.active && s.console === c).map((s) => s.id);
        if (!pool.length) throw new Error(`No active ${G.CONSOLES[c].name} station. Add one in Settings.`);
        const id = "GB" + new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(2).replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
        for (const sid of pool) {
          const { error } = await sb.from("bookings").insert({
            id, console: c, station_id: sid, starts_at: start.toISOString(), ends_at: end.toISOString(),
            minutes: mn, players: p, amount: r.amount, name: f.name.value.trim() || "Walk-in", phone, source: f.source.value,
          });
          if (!error) { toast("Booking saved"); bkDate = f.date.value; if (location.hash.startsWith("#bookings")) bookings(); else location.hash = "#bookings"; return; }
          if (error.code !== "23P01") throw error;
        }
        throw new Error("Every matching station is busy at that time.");
      },
    });
    const f = $("[data-sheet-form]");
    const sync = () => {
      const c = G.CONSOLES[f.console.value];
      const pv = +f.players.value || 2, mv = +f.minutes.value || 60;
      f.players.innerHTML = opts(c.players, c.players.includes(pv) ? pv : c.players[0], (v) => `${v}`);
      f.minutes.innerHTML = opts(c.minutes, c.minutes.includes(mv) ? mv : c.minutes[0], mins);
      const sv = f.station.value;
      f.station.innerHTML = `<option value="">Any free</option>` + cache.stations.filter((s) => s.active && s.console === f.console.value).map((s) => `<option value="${s.id}" ${String(s.id) === sv ? "selected" : ""}>${esc(s.name)}</option>`).join("");
      price();
    };
    const price = () => {
      const r = G.RATES[`${f.console.value}:${f.minutes.value}:${f.players.value}`];
      $("[data-wprice]").innerHTML = r ? `Charge <b>${inr(r.amount)}</b>${r.bonus ? ` · plays ${mins(+f.minutes.value + r.bonus)}` : ""}` : "";
    };
    f.console.onchange = sync;
    f.players.onchange = price;
    f.minutes.onchange = price;
    sync();
  }

  /* =========================================================
     ORDERS
     ========================================================= */
  let orderFilter = "new";
  async function orders() {
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    const list = await run(sb.from("orders").select("*").order("created_at", { ascending: false }).limit(300));
    const tabs = ["new", "confirmed", "packed", "out", "done", "cancelled", "all"];
    const count = (s) => (s === "all" ? list.length : list.filter((o) => o.status === s).length);
    const shown = orderFilter === "all" ? list : list.filter((o) => o.status === orderFilter);
    viewport.innerHTML = `
      <div class="seg tabs" role="tablist">${tabs.map((t) => `<button role="tab" data-f="${t}" aria-selected="${t === orderFilter}">${t === "all" ? "All" : STATUS[t][0]} <small>${count(t)}</small></button>`).join("")}</div>
      ${shown.length ? `<div class="card"><div class="rows">${shown.map((o) => `
        <button class="row" data-o="${o.id}">
          <div><b>${esc(o.name)}</b><small>${o.id} · ${when(o.created_at)} · ${o.items.reduce((s, i) => s + i.qty, 0)} item(s)</small></div>
          <div class="row__end"><b>${inr(o.total)}</b><span>${chip(o.status)} <span class="chip chip--${o.payment_status === "paid" ? "green" : "muted"}">${o.payment_method.toUpperCase()} ${o.payment_status === "paid" ? "paid" : "due"}</span></span></div>
        </button>`).join("")}</div></div>` : empty(orderFilter === "new" ? "No new orders. Nice." : "Nothing here.")}`;
    viewport.onclick = (e) => {
      const t = e.target.closest("[data-f]"); if (t) { orderFilter = t.dataset.f; return orders(); }
      const o = e.target.closest("[data-o]"); if (o) orderSheet(list.find((x) => x.id === o.dataset.o));
    };
    if (params.get("id")) { history.replaceState(null, "", "#orders"); const o = list.find((x) => x.id === params.get("id")); o && orderSheet(o); }
  }

  function orderSheet(o) {
    const flow = ["new", "confirmed", "packed", "out", "done"];
    const steps = o.fulfilment === "pickup" ? flow.filter((s) => s !== "out") : flow;
    openSheet({
      title: `Order ${o.id}`,
      wide: true,
      body: `
        <div class="seg steps-seg" role="radiogroup" aria-label="Status">${steps.map((s) => `<button type="button" role="radio" data-st="${s}" aria-checked="${o.status === s}">${STATUS[s][0]}</button>`).join("")}</div>
        <div class="cols cols--sheet">
          <div>
            <h3 class="sub">Items</h3>
            <div class="rows">${o.items.map((i) => `<div class="row"><div><b>${esc(i.name)}</b><small>${esc(i.variant || "")} · ${inr(i.price)} × ${i.qty}</small></div><div class="row__end"><b>${inr(i.price * i.qty)}</b></div></div>`).join("")}</div>
            <dl class="dl">
              <div><dt>Subtotal</dt><dd>${inr(o.subtotal)}</dd></div>
              ${o.delivery_fee ? `<div><dt>Delivery</dt><dd>${inr(o.delivery_fee)}</dd></div>` : ""}
              <div><dt>Total</dt><dd><b>${inr(o.total)}</b></dd></div>
            </dl>
          </div>
          <div>
            <h3 class="sub">Customer</h3>
            <dl class="dl">
              <div><dt>Name</dt><dd>${esc(o.name)}</dd></div>
              <div><dt>Phone</dt><dd><a href="tel:+91${esc(o.phone)}">${esc(o.phone)}</a></dd></div>
              <div><dt>${o.fulfilment === "pickup" ? "Pickup" : "Deliver to"}</dt><dd>${o.fulfilment === "pickup" ? "At the arena" : `${esc(o.address)}, ${esc(o.pincode)}`}</dd></div>
              ${o.notes ? `<div><dt>Note</dt><dd>${esc(o.notes)}</dd></div>` : ""}
              <div><dt>Payment</dt><dd>${o.payment_method === "upi" ? "UPI" : o.fulfilment === "pickup" ? "Pay at pickup" : "Cash on delivery"}${o.utr ? `<br><small>UTR ${esc(o.utr)}</small>` : ""}</dd></div>
              <div><dt>Placed</dt><dd>${when(o.created_at)}</dd></div>
            </dl>
            <label class="check"><input type="checkbox" name="paid" ${o.payment_status === "paid" ? "checked" : ""} /> Payment received</label>
            <label class="field"><span>Staff note</span><textarea name="staff_note" rows="2" maxlength="500">${esc(o.staff_note || "")}</textarea></label>
            <a class="btn btn--wa btn--sm" target="_blank" rel="noopener" href="${wa(`Hi ${o.name}, this is Gizze Gaming Arena about your order ${o.id} (${inr(o.total)}).`, "91" + o.phone)}">WhatsApp customer</a>
          </div>
        </div>`,
      foot: `${o.status !== "cancelled" ? `<button type="button" class="btn btn--ghost btn--sm" data-cancel>Cancel order</button>` : ""}<button class="btn" type="submit">Save</button>`,
      onSubmit: async (f) => {
        const st = $("[data-st][aria-checked=true]", f);
        await run(sb.from("orders").update({
          status: st ? st.dataset.st : o.status,
          payment_status: f.paid.checked ? "paid" : "pending",
          staff_note: f.staff_note.value.trim(),
        }).eq("id", o.id));
        toast("Order updated"); orders(); badges();
      },
    });
    $("[data-sheet-body]").onclick = (e) => {
      const b = e.target.closest("[data-st]"); if (!b) return;
      $$("[data-st]", $("[data-sheet-body]")).forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    };
    const c = $("[data-cancel]");
    if (c) c.onclick = async () => {
      if (!confirmBox("Cancel this order? Its items go back into stock.")) return;
      try { await run(sb.from("orders").update({ status: "cancelled" }).eq("id", o.id)); toast("Order cancelled, stock restored"); closeSheet(); orders(); badges(); }
      catch (err) { fail(err); }
    };
  }

  /* =========================================================
     PRODUCTS
     ========================================================= */
  let prodQ = "", prodCat = "";
  async function products() {
    const list = await run(sb.from("products").select("*").order("sort").order("created_at", { ascending: false }));
    actions.innerHTML = `<button class="btn btn--sm" data-new>+ New product</button>`;
    $("[data-new]").onclick = () => productSheet(null);
    const draw = () => {
      const shown = list.filter((p) => (!prodCat || p.category_id === prodCat) && (!prodQ || `${p.name} ${p.variant}`.toLowerCase().includes(prodQ)));
      $("[data-plist]").innerHTML = shown.length ? shown.map((p) => `
        <div class="row row--prod${p.active ? "" : " is-off"}" data-p="${p.id}">
          <div class="row__img">${thumb(p)}</div>
          <div><b>${esc(p.name)}</b><small>${esc(p.variant || "")}${p.variant ? " · " : ""}${esc((cache.cats.find((c) => c.id === p.category_id) || {}).name || "No category")}</small></div>
          <div class="row__mid"><b>${inr(p.price)}</b>${p.mrp && p.mrp > p.price ? `<s>${inr(p.mrp)}</s>` : ""}</div>
          <div class="row__mid"><b class="${p.stock <= 0 ? "bad" : p.stock <= p.low_stock ? "warn" : ""}">${p.stock}</b><small>in stock</small></div>
          <label class="switch" title="Show in store"><input type="checkbox" data-toggle ${p.active ? "checked" : ""} /><i></i></label>
        </div>`).join("") : empty(list.length ? "No products match." : "No products yet. Add your first one.");
    };
    viewport.innerHTML = `
      <div class="filters">
        <input type="search" placeholder="Search products" value="${esc(prodQ)}" data-q />
        <select data-cat><option value="">All categories</option>${cache.cats.map((c) => `<option value="${c.id}" ${c.id === prodCat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <span class="muted">${list.length} products · ${list.filter((p) => p.active).length} live</span>
      </div>
      <div class="card"><div class="rows" data-plist></div></div>`;
    draw();
    $("[data-q]").oninput = (e) => { prodQ = e.target.value.trim().toLowerCase(); draw(); };
    $("[data-cat]").onchange = (e) => { prodCat = e.target.value; draw(); };
    viewport.onclick = async (e) => {
      const row = e.target.closest("[data-p]"); if (!row) return;
      const p = list.find((x) => x.id === row.dataset.p);
      if (e.target.closest(".switch")) {
        if (e.target.matches("[data-toggle]")) {
          try { await run(sb.from("products").update({ active: e.target.checked }).eq("id", p.id)); p.active = e.target.checked; row.classList.toggle("is-off", !p.active); toast(p.active ? "Now live in the store" : "Hidden from the store"); }
          catch (err) { e.target.checked = !e.target.checked; fail(err); }
        }
        return;
      }
      productSheet(p);
    };
  }

  async function resizeImage(file, max = 1400) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob((b) => res(b), "image/webp", 0.85));
  }

  function productSheet(p) {
    const isNew = !p;
    p = p || { name: "", variant: "", description: "", price: "", mrp: "", stock: 0, low_stock: 3, images: [], tags: [], arena_only: false, active: true, sort: 0, category_id: cache.cats[0] ? cache.cats[0].id : null };
    let images = (p.images || []).slice();
    const removed = [];
    openSheet({
      title: isNew ? "New product" : "Edit product",
      wide: true,
      body: `
        <div class="pedit">
          <div class="pedit__imgs">
            <div class="imgs" data-imgs></div>
            <label class="upload"><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-file /><span>+ Add photos</span><small>JPG, PNG or WebP. Resized for you.</small></label>
          </div>
          <div class="grid2">
            <label class="field span2"><span>Name</span><input name="name" required maxlength="80" value="${esc(p.name)}" /></label>
            <label class="field"><span>Category</span><select name="category_id"><option value="">None</option>${cache.cats.map((c) => `<option value="${c.id}" ${c.id === p.category_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
            <label class="field"><span>Variant <small>(colour, size…)</small></span><input name="variant" maxlength="60" value="${esc(p.variant)}" /></label>
            <label class="field"><span>Price (₹)</span><input name="price" type="number" min="0" step="1" required value="${p.price}" /></label>
            <label class="field"><span>MRP (₹) <small>optional, shows a discount</small></span><input name="mrp" type="number" min="0" step="1" value="${p.mrp ?? ""}" /></label>
            ${isNew ? `<label class="field"><span>Opening stock</span><input name="stock" type="number" min="0" step="1" value="0" /></label>` : `<div class="field"><span>Stock</span><p class="stockline"><b>${p.stock}</b> · change it in <a href="#inventory">Inventory</a></p></div>`}
            <label class="field"><span>Low-stock alert at</span><input name="low_stock" type="number" min="0" step="1" value="${p.low_stock}" /></label>
            <label class="field span2"><span>Description</span><textarea name="description" rows="4" maxlength="1500">${esc(p.description)}</textarea></label>
            <label class="field"><span>Sort order <small>(lower shows first)</small></span><input name="sort" type="number" step="1" value="${p.sort}" /></label>
            <div class="field"><span>Labels</span>
              <div class="checks">
                <label class="check"><input type="checkbox" name="t_bestseller" ${(p.tags || []).includes("bestseller") ? "checked" : ""} /> Bestseller</label>
                <label class="check"><input type="checkbox" name="t_new" ${(p.tags || []).includes("new") ? "checked" : ""} /> New</label>
                <label class="check"><input type="checkbox" name="arena_only" ${p.arena_only ? "checked" : ""} /> Pickup at arena only</label>
                <label class="check"><input type="checkbox" name="active" ${p.active ? "checked" : ""} /> Show in store</label>
              </div>
            </div>
          </div>
        </div>`,
      foot: `${isNew ? "" : `<button type="button" class="btn btn--ghost btn--sm danger" data-del>Delete</button>`}<button class="btn" type="submit">${isNew ? "Create product" : "Save changes"}</button>`,
      onSubmit: async (f) => {
        const name = f.name.value.trim();
        const price = Math.round(+f.price.value);
        if (name.length < 2) throw new Error("Give the product a name.");
        if (!(price >= 0) || f.price.value === "") throw new Error("Enter a price.");
        const row = {
          name, variant: f.variant.value.trim(), description: f.description.value.trim(),
          category_id: f.category_id.value || null, price,
          mrp: f.mrp.value ? Math.round(+f.mrp.value) : null,
          low_stock: Math.max(0, Math.round(+f.low_stock.value || 0)), sort: Math.round(+f.sort.value || 0),
          tags: [f.t_bestseller.checked && "bestseller", f.t_new.checked && "new"].filter(Boolean),
          arena_only: f.arena_only.checked, active: f.active.checked, images,
        };
        if (isNew) {
          let s = slug(name), saved = null;
          for (let i = 0; i < 5 && !saved; i++) {
            const { data, error } = await sb.from("products").insert({ ...row, slug: i ? `${s}-${i + 1}` : s }).select().single();
            if (!error) saved = data; else if (error.code !== "23505") throw error;
          }
          if (!saved) throw new Error("A product with this name already exists.");
          const open = Math.round(+f.stock.value || 0);
          if (open > 0) await run(sb.rpc("adjust_stock", { p_product: saved.id, p_delta: open, p_reason: "restock", p_ref: "opening stock" }));
          toast("Product created");
        } else {
          await run(sb.from("products").update(row).eq("id", p.id));
          toast("Saved");
        }
        if (removed.length) await sb.storage.from("products").remove(removed.filter((r) => !/^https?:/.test(r)));
        products(); badges();
      },
    });
    const box = $("[data-imgs]");
    const drawImgs = () => {
      box.innerHTML = images.length ? images.map((src, i) => `
        <div class="img${i === 0 ? " is-cover" : ""}">
          <img src="${esc(imgUrl(src))}" alt="" />
          <div class="img__tools">
            ${i ? `<button type="button" data-cover="${i}" title="Make cover">★</button>` : `<span>Cover</span>`}
            <button type="button" data-rm="${i}" title="Remove">×</button>
          </div>
        </div>`).join("") : `<p class="muted small">No photos yet. The store shows the product's initials until you add one.</p>`;
    };
    drawImgs();
    box.onclick = (e) => {
      const c = e.target.closest("[data-cover]"), r = e.target.closest("[data-rm]");
      if (c) { const [x] = images.splice(+c.dataset.cover, 1); images.unshift(x); drawImgs(); }
      if (r) { removed.push(...images.splice(+r.dataset.rm, 1)); drawImgs(); }
    };
    $("[data-file]").onchange = async (e) => {
      const files = [...e.target.files].slice(0, 8);
      e.target.value = "";
      const label = $(".upload span"); label.textContent = "Uploading…";
      for (const file of files) {
        try {
          if (file.size > 15 * 1024 * 1024) throw new Error(`${file.name} is over 15 MB`);
          const blob = await resizeImage(file);
          const path = `${slug(($("[name=name]").value || "product"))}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.webp`;
          await run(sb.storage.from("products").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" }));
          images.push(path); drawImgs();
        } catch (err) { fail(err); }
      }
      label.textContent = "+ Add photos";
    };
    const del = $("[data-del]");
    if (del) del.onclick = async () => {
      if (!confirmBox(`Delete "${p.name}" for good? Past orders keep their copy of it.`)) return;
      try {
        await run(sb.from("products").delete().eq("id", p.id));
        const own = (p.images || []).filter((r) => !/^https?:/.test(r));
        if (own.length) await sb.storage.from("products").remove(own);
        toast("Product deleted"); closeSheet(); products(); badges();
      } catch (err) { fail(err); }
    };
  }

  /* =========================================================
     INVENTORY
     ========================================================= */
  async function inventory() {
    const [list, moves] = await Promise.all([
      run(sb.from("products").select("id,name,variant,stock,low_stock,images,active").order("stock").order("name")),
      run(sb.from("stock_moves").select("*,products(name)").order("created_at", { ascending: false }).limit(60)),
    ]);
    const units = list.reduce((s, p) => s + p.stock, 0);
    viewport.innerHTML = `
      <div class="kpis kpis--3">
        <div class="kpi"><small>Products</small><b>${list.length}</b><span>${list.filter((p) => p.active).length} live</span></div>
        <div class="kpi"><small>Units in stock</small><b>${units}</b><span>across all products</span></div>
        <div class="kpi${list.some((p) => p.stock <= p.low_stock) ? " kpi--warn" : ""}"><small>Low or out</small><b>${list.filter((p) => p.stock <= p.low_stock).length}</b><span>at or under alert level</span></div>
      </div>
      <div class="cols cols--inv">
        <section class="card">
          <header class="card__head"><h2>Stock levels</h2></header>
          ${list.length ? `<div class="rows">${list.map((p) => `
            <div class="row row--inv" data-i="${p.id}">
              <div class="row__img">${thumb(p)}</div>
              <div><b>${esc(p.name)}</b><small>${esc(p.variant || "")}${p.active ? "" : " · hidden"}</small></div>
              <div class="row__mid"><b class="${p.stock <= 0 ? "bad" : p.stock <= p.low_stock ? "warn" : ""}">${p.stock}</b><small>alert at ${p.low_stock}</small></div>
              <div class="adj"><input type="number" min="1" step="1" value="1" aria-label="Quantity" /><button type="button" class="btn btn--sm" data-add>+ Add</button><button type="button" class="btn btn--sm btn--ghost" data-sub>− Remove</button></div>
            </div>`).join("")}</div>` : empty("No products yet.")}
        </section>
        <section class="card">
          <header class="card__head"><h2>Stock history</h2></header>
          ${moves.length ? `<div class="rows">${moves.map((m) => `
            <div class="row"><div><b>${esc(m.products ? m.products.name : "Deleted product")}</b><small>${m.reason}${m.ref ? " · " + esc(m.ref) : ""} · ${when(m.created_at)}${m.by_email ? " · " + esc(m.by_email.split("@")[0]) : ""}</small></div><div class="row__end"><b class="${m.delta > 0 ? "good" : "bad"}">${m.delta > 0 ? "+" : ""}${m.delta}</b></div></div>`).join("")}</div>` : empty("Stock changes show up here.")}
        </section>
      </div>`;
    viewport.onclick = async (e) => {
      const b = e.target.closest("[data-add],[data-sub]"); if (!b) return;
      const row = b.closest("[data-i]");
      const n = Math.round(+$("input", row).value);
      if (!(n > 0)) return toast("Enter a quantity", "error");
      const add = b.matches("[data-add]");
      const note = add ? "" : (window.prompt("Reason for removing (damaged, used at arena, count fix…)", "count fix") ?? null);
      if (note === null) return;
      try {
        const left = await run(sb.rpc("adjust_stock", { p_product: row.dataset.i, p_delta: add ? n : -n, p_reason: add ? "restock" : "adjust", p_ref: note }));
        toast(`Stock now ${left}`); inventory(); badges();
      } catch (err) { fail(/check/i.test(err.message) ? new Error("Can't remove more than what's in stock.") : err); }
    };
  }

  /* =========================================================
     CATEGORIES
     ========================================================= */
  async function categories() {
    const [cats, prods] = await Promise.all([
      run(sb.from("categories").select("*").order("sort")),
      run(sb.from("products").select("category_id")),
    ]);
    cache.cats = cats;
    actions.innerHTML = `<button class="btn btn--sm" data-new>+ New category</button>`;
    $("[data-new]").onclick = () => catSheet(null, cats.length);
    viewport.innerHTML = `<div class="card">${cats.length ? `<div class="rows">${cats.map((c) => `
      <div class="row row--cat${c.active ? "" : " is-off"}" data-c="${c.id}">
        <div><b>${esc(c.name)}</b><small>/${esc(c.id)} · sort ${c.sort}</small></div>
        <div class="row__mid"><b>${prods.filter((p) => p.category_id === c.id).length}</b><small>products</small></div>
        <label class="switch" title="Show in store"><input type="checkbox" data-toggle ${c.active ? "checked" : ""} /><i></i></label>
      </div>`).join("")}</div>` : empty("No categories yet.")}</div>
      <p class="muted small">Hidden categories also hide their products' filter chip in the store. Products stay visible under "All".</p>`;
    viewport.onclick = async (e) => {
      const row = e.target.closest("[data-c]"); if (!row) return;
      const c = cats.find((x) => x.id === row.dataset.c);
      if (e.target.closest(".switch")) {
        if (e.target.matches("[data-toggle]")) {
          try { await run(sb.from("categories").update({ active: e.target.checked }).eq("id", c.id)); row.classList.toggle("is-off", !e.target.checked); }
          catch (err) { e.target.checked = !e.target.checked; fail(err); }
        }
        return;
      }
      catSheet(c, 0, prods.filter((p) => p.category_id === c.id).length);
    };
  }
  function catSheet(c, n, used) {
    const isNew = !c;
    openSheet({
      title: isNew ? "New category" : "Edit category",
      body: `
        <label class="field"><span>Name</span><input name="name" required maxlength="40" value="${esc(c ? c.name : "")}" /></label>
        <label class="field"><span>Sort order</span><input name="sort" type="number" step="1" value="${c ? c.sort : n + 1}" /></label>`,
      foot: `${isNew ? "" : `<button type="button" class="btn btn--ghost btn--sm danger" data-del>Delete</button>`}<button class="btn" type="submit">${isNew ? "Create" : "Save"}</button>`,
      onSubmit: async (f) => {
        const name = f.name.value.trim();
        if (name.length < 2) throw new Error("Enter a name.");
        if (isNew) await run(sb.from("categories").insert({ id: slug(name), name, sort: Math.round(+f.sort.value || 0) }));
        else await run(sb.from("categories").update({ name, sort: Math.round(+f.sort.value || 0) }).eq("id", c.id));
        toast("Saved"); categories();
      },
    });
    const del = $("[data-del]");
    if (del) del.onclick = async () => {
      if (!confirmBox(used ? `${used} product(s) use "${c.name}". They'll be left without a category. Delete anyway?` : `Delete "${c.name}"?`)) return;
      try { await run(sb.from("categories").delete().eq("id", c.id)); toast("Category deleted"); closeSheet(); categories(); }
      catch (err) { fail(err); }
    };
  }

  /* =========================================================
     SETTINGS
     ========================================================= */
  async function settings() {
    const [rows, stations, staff] = await Promise.all([
      run(sb.from("settings").select("*")),
      run(sb.from("stations").select("*").order("sort").order("id")),
      run(sb.from("staff").select("*").order("created_at")),
    ]);
    cache.stations = stations;
    const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const owner = me.role === "owner";
    viewport.innerHTML = `
      <div class="cols">
        <form class="card" data-set-form>
          <header class="card__head"><h2>Arena &amp; store</h2></header>
          <div class="grid2 pad">
            <label class="field"><span>Opens</span><input name="open_time" type="time" value="${esc(s.open_time || "10:00")}" /></label>
            <label class="field"><span>Closes</span><input name="close_time" type="time" value="${esc(s.close_time || "23:00")}" /></label>
            <label class="check span2"><input type="checkbox" name="bookings_open" ${s.bookings_open !== false ? "checked" : ""} /> Accept online slot bookings</label>
            <label class="field"><span>Delivery fee (₹)</span><input name="delivery_fee" type="number" min="0" step="1" value="${+s.delivery_fee || 0}" /></label>
            <label class="field"><span>WhatsApp number</span><input name="whatsapp" value="${esc(s.whatsapp || G.whatsapp)}" /></label>
            <label class="field span2"><span>Delivery note</span><input name="delivery_note" maxlength="200" value="${esc(s.delivery_note || "")}" /></label>
            <label class="field"><span>UPI ID</span><input name="upi_id" placeholder="name@bank" value="${esc(s.upi_id || "")}" /><small>Shows a QR code to customers who pay by UPI.</small></label>
            <label class="field"><span>UPI payee name</span><input name="upi_name" value="${esc(s.upi_name || "")}" /></label>
          </div>
          <div class="pad"><button class="btn" type="submit">Save settings</button></div>
        </form>

        <form class="card" data-game-form>
          <header class="card__head"><h2>Neon Run offer</h2><span class="chip chip--${s.game_on ? "gold" : "muted"}">${s.game_on ? "On" : "Off"}</span></header>
          <div class="grid2 pad">
            <label class="check span2"><input type="checkbox" name="game_on" ${s.game_on ? "checked" : ""} /> Give a reward when a player beats the target score</label>
            <label class="field span2"><span>Offer shown to the winner</span><input name="game_offer" maxlength="80" placeholder="10% off your next session" value="${esc(s.game_offer || "")}" /></label>
            <label class="field"><span>Code</span><input name="game_code" maxlength="20" placeholder="NEON10" value="${esc(s.game_code || "")}" style="text-transform:uppercase" /><small>Players send this to you on WhatsApp. Change it to end an offer.</small></label>
            <label class="field"><span>Target score</span><input name="game_target" type="number" min="50" max="5000" step="10" value="${+s.game_target || 200}" /><small>200 is beaten by most players in 1–3 tries. Raise it to make the offer rarer.</small></label>
          </div>
          <p class="muted small pad">The game is in the sunset section at the end of the home page. The code is visible to anyone who wins, so keep offers small and check it at the counter.</p>
          <div class="pad"><button class="btn" type="submit">Save offer</button></div>
        </form>

        <section class="card">
          <header class="card__head"><h2>Stations</h2><button class="btn btn--sm btn--ghost" type="button" data-add-st>+ Add</button></header>
          <div class="rows">${stations.map((x) => `
            <div class="row${x.active ? "" : " is-off"}" data-st="${x.id}">
              <div><b>${esc(x.name)}</b><small>${G.CONSOLES[x.console].name}</small></div>
              <button type="button" class="btn btn--sm btn--ghost" data-rename>Rename</button>
              <label class="switch" title="Bookable"><input type="checkbox" data-toggle ${x.active ? "checked" : ""} /><i></i></label>
            </div>`).join("")}</div>
          <p class="muted small pad">Each active station can hold one booking at a time. Switch one off while it's being repaired.</p>
        </section>

        <section class="card">
          <header class="card__head"><h2>Staff logins</h2>${owner ? `<button class="btn btn--sm btn--ghost" type="button" data-add-staff>+ Add</button>` : ""}</header>
          <div class="rows">${staff.map((x) => `
            <div class="row" data-staff="${esc(x.email)}">
              <div><b>${esc(x.name || x.email.split("@")[0])}</b><small>${esc(x.email)}</small></div>
              <span class="chip chip--${x.role === "owner" ? "gold" : "muted"}">${x.role}</span>
              ${owner && x.email !== me.email ? `<button type="button" class="btn btn--sm btn--ghost" data-rm-staff>Remove</button>` : ""}
            </div>`).join("")}</div>
          <p class="muted small pad">New staff: add their email here, then they open the Arena, tap <b>First time? Set a password</b> and confirm the email we send.</p>
        </section>

        <section class="card">
          <header class="card__head"><h2>Rate card</h2></header>
          <p class="muted small pad">Prices come from the Dec 2026 poster: PS5 and PS4 Pro share one table, PS4 Pro adds +10/15/20 free minutes, PS2 is ₹69 per controller per hour, VR is ₹150/249/349. To change prices, ask The Vincis so the website and booking system change together.</p>
        </section>
      </div>`;

    $("[data-set-form]").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const up = [
        ["open_time", f.open_time.value], ["close_time", f.close_time.value], ["bookings_open", f.bookings_open.checked],
        ["delivery_fee", Math.max(0, Math.round(+f.delivery_fee.value || 0))], ["whatsapp", f.whatsapp.value.replace(/\D/g, "")],
        ["delivery_note", f.delivery_note.value.trim()], ["upi_id", f.upi_id.value.trim()], ["upi_name", f.upi_name.value.trim()],
      ].map(([key, value]) => ({ key, value }));
      if (f.open_time.value >= f.close_time.value) return toast("Closing time must be after opening time", "error");
      try { await run(sb.from("settings").upsert(up)); toast("Settings saved"); } catch (err) { fail(err); }
    };
    $("[data-game-form]").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const code = f.game_code.value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const offer = f.game_offer.value.trim();
      if (f.game_on.checked && (!code || !offer)) return toast("Add the offer and a code before switching it on", "error");
      const up = [["game_on", f.game_on.checked], ["game_offer", offer], ["game_code", code],
        ["game_target", Math.min(5000, Math.max(50, Math.round(+f.game_target.value || 200)))]].map(([key, value]) => ({ key, value }));
      try { await run(sb.from("settings").upsert(up)); toast(f.game_on.checked ? "Offer is live" : "Offer saved (off)"); settings(); } catch (err) { fail(err); }
    };
    viewport.onclick = async (e) => {
      if (e.target.closest("[data-add-st]")) return stationSheet();
      if (e.target.closest("[data-add-staff]")) return staffSheet();
      const st = e.target.closest("[data-st]");
      if (st) {
        const x = stations.find((y) => y.id === +st.dataset.st);
        if (e.target.matches("[data-toggle]")) {
          try { await run(sb.from("stations").update({ active: e.target.checked }).eq("id", x.id)); st.classList.toggle("is-off", !e.target.checked); cache.stations = await run(sb.from("stations").select("*").order("sort").order("id")); }
          catch (err) { e.target.checked = !e.target.checked; fail(err); }
        }
        if (e.target.closest("[data-rename]")) {
          const n = window.prompt("Station name", x.name);
          if (n && n.trim()) { try { await run(sb.from("stations").update({ name: n.trim() }).eq("id", x.id)); settings(); } catch (err) { fail(err); } }
        }
        return;
      }
      const rm = e.target.closest("[data-rm-staff]");
      if (rm) {
        const email = rm.closest("[data-staff]").dataset.staff;
        if (!confirmBox(`Remove ${email}? They lose access straight away.`)) return;
        try { await run(sb.from("staff").delete().eq("email", email)); settings(); } catch (err) { fail(err); }
      }
    };
  }
  function stationSheet() {
    openSheet({
      title: "Add station",
      body: `<label class="field"><span>Console</span><select name="console">${Object.entries(G.CONSOLES).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join("")}</select></label>
             <label class="field"><span>Name</span><input name="name" placeholder="PS5 · 3" required maxlength="40" /></label>`,
      foot: `<button class="btn" type="submit">Add station</button>`,
      onSubmit: async (f) => {
        if (!f.name.value.trim()) throw new Error("Name the station.");
        await run(sb.from("stations").insert({ console: f.console.value, name: f.name.value.trim(), sort: cache.stations.length + 1 }));
        toast("Station added"); settings();
      },
    });
  }
  function staffSheet() {
    openSheet({
      title: "Add staff",
      body: `<label class="field"><span>Email</span><input name="email" type="email" required /></label>
             <label class="field"><span>Name</span><input name="name" maxlength="40" /></label>
             <label class="field"><span>Role</span><select name="role"><option value="staff">Staff: bookings, orders, products</option><option value="owner">Owner: also manages staff</option></select></label>`,
      foot: `<button class="btn" type="submit">Add</button>`,
      onSubmit: async (f) => {
        const email = f.email.value.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email.");
        await run(sb.from("staff").insert({ email, name: f.name.value.trim(), role: f.role.value }));
        toast("Added. Ask them to set a password in the Arena."); settings();
      },
    });
  }
})();
