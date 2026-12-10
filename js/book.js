/* GIZZE · slot booking */
(() => {
  "use strict";
  const { G, db, settings, inr, esc, $, $$, wa, mins, rate, fmtTime, fmtDay, istDate, toast, initNav } = window.Gz;
  initNav();

  const form = $("[data-form]");
  const q = new URLSearchParams(location.search);
  const S = { console: "ps5", players: 2, minutes: 60, date: istDate(), start: null, grid: [] };

  if (G.CONSOLES[q.get("c")]) S.console = q.get("c");
  fixCombo(+q.get("p") || S.players, +q.get("m") || S.minutes);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get("d") || "") && q.get("d") >= istDate()) S.date = q.get("d");

  function fixCombo(p, m) {
    const c = G.CONSOLES[S.console];
    S.players = c.players.includes(p) ? p : c.players.includes(2) ? 2 : c.players[0];
    S.minutes = c.minutes.includes(m) ? m : c.minutes.includes(60) ? 60 : c.minutes[0];
  }

  /* ---------------- pickers ---------------- */
  const pick = (name) => $(`[data-pick="${name}"]`);
  function radios(el, items, current) {
    el.innerHTML = items.map(([v, label, sub]) =>
      `<button type="button" role="radio" data-v="${v}" aria-checked="${String(v) === String(current)}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`).join("");
  }
  function renderPickers() {
    const c = G.CONSOLES[S.console];
    $$("[data-v]", pick("console")).forEach((b) => b.setAttribute("aria-checked", String(b.dataset.v === S.console)));
    const isVr = S.console === "vr";
    $("[data-players-step]").hidden = isVr;
    $("[data-players-label]").textContent = S.console === "ps2" ? "Controllers" : "Players";
    $$("[data-n]").forEach((n) => (n.textContent = +n.dataset.n - (isVr ? 1 : 0)));
    radios(pick("players"), c.players.map((p) => {
      const r = rate(S.console, S.minutes, p);
      return [p, p === 1 && S.console !== "ps2" ? "Solo" : String(p), r ? (p > 1 ? `${inr(r.amount / p)} each` : inr(r.amount)) : ""];
    }), S.players);
    radios(pick("minutes"), c.minutes.map((m) => {
      const r = rate(S.console, m, S.players);
      return [m, mins(m), r ? inr(r.amount) + (r.bonus ? ` · +${r.bonus} min` : "") : ""];
    }), S.minutes);
  }
  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick] [data-v]"); if (!b) return;
    const name = b.parentElement.dataset.pick;
    if (name === "console") { S.console = b.dataset.v; fixCombo(S.players, S.minutes); }
    else S[name] = +b.dataset.v;
    S.start = null;
    renderPickers(); renderSummary(); loadSlots();
  });

  /* ---------------- days ---------------- */
  const daysEl = $("[data-days]");
  function renderDays() {
    const out = [];
    const base = new Date(istDate() + "T12:00:00+05:30");
    for (let i = 0; i < 14; i++) {
      const d = new Date(base.getTime() + i * 864e5);
      const iso = istDate(d);
      const top = i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
      const bottom = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
      out.push(`<button type="button" role="radio" data-day="${iso}" aria-checked="${iso === S.date}"><b>${top}</b><small>${bottom}</small></button>`);
    }
    daysEl.innerHTML = out.join("");
    const sel = $('[aria-checked="true"]', daysEl);
    sel && sel.scrollIntoView({ block: "nearest", inline: "center" });
  }
  daysEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-day]"); if (!b) return;
    S.date = b.dataset.day; S.start = null;
    $$("[data-day]", daysEl).forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    renderSummary(); loadSlots();
  });

  /* ---------------- slots ---------------- */
  const slotsEl = $("[data-slots]");
  const hint = $("[data-slots-hint]");
  let loadSeq = 0;
  async function localGrid() {
    // no database: list every start time inside opening hours, availability unknown
    const s = await settings();
    const [oh, om] = String(s.open_time).split(":").map(Number);
    const [ch, cm] = String(s.close_time).split(":").map(Number);
    const out = [];
    for (let t = oh * 60 + om; t + S.minutes <= ch * 60 + cm; t += 30) {
      const iso = `${S.date}T${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}:00+05:30`;
      if (new Date(iso) > Date.now() + 10 * 60000) out.push({ starts_at: iso, free: null, total: null });
    }
    return out;
  }
  async function loadSlots() {
    const seq = ++loadSeq;
    slotsEl.innerHTML = Array.from({ length: 12 }, () => `<span class="slot slot--skel"></span>`).join("");
    hint.textContent = "";
    let grid;
    try {
      grid = db.live ? await db.rpc("slot_grid", { p_console: S.console, p_date: S.date, p_minutes: S.minutes }) : await localGrid();
    } catch (e) {
      grid = await localGrid();
      hint.textContent = "Couldn't load live availability. We'll confirm your time on WhatsApp.";
    }
    if (seq !== loadSeq) return;
    S.grid = grid;
    if (!grid.length) {
      slotsEl.innerHTML = "";
      hint.innerHTML = S.date === istDate() ? "No more start times today. Pick another day." : "No start times on this day.";
      return;
    }
    if (grid[0].total === 0) {
      slotsEl.innerHTML = "";
      hint.textContent = `${G.CONSOLES[S.console].name} isn't available for online booking right now. WhatsApp us.`;
      return;
    }
    const anyFree = grid.some((g) => g.free !== 0);
    slotsEl.innerHTML = grid.map((g) => {
      const full = g.free === 0;
      const tag = g.free == null ? "" : full ? "Full" : g.free === 1 ? "Last one" : `${g.free} free`;
      return `<button type="button" class="slot${full ? " is-full" : ""}${g.free === 1 ? " is-last" : ""}" data-start="${g.starts_at}" aria-pressed="${S.start === g.starts_at}" ${full ? "disabled" : ""}>
        <b>${fmtTime(g.starts_at)}</b>${tag ? `<small>${tag}</small>` : ""}</button>`;
    }).join("");
    if (S.start && !grid.some((g) => g.starts_at === S.start && g.free !== 0)) {
      S.start = null; renderSummary();
      toast("Your picked time just filled up. Pick another.", "error");
    }
    if (!anyFree) hint.textContent = "Fully booked for this duration. Try a shorter session or another day.";
    else if (!db.live) hint.textContent = "Pick a time and we'll confirm it on WhatsApp.";
  }
  slotsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-start]"); if (!b || b.disabled) return;
    S.start = b.dataset.start;
    $$("[data-start]", slotsEl).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderSummary();
    if (matchMedia("(max-width: 900px)").matches) $("[data-details]").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------------- summary ---------------- */
  function whenText() {
    if (!S.start) return "Pick a time";
    const r = rate(S.console, S.minutes, S.players);
    const end = new Date(new Date(S.start).getTime() + (S.minutes + (r ? r.bonus : 0)) * 60000);
    return `${fmtDay(S.start)} · ${fmtTime(S.start)} – ${fmtTime(end)}`;
  }
  function renderSummary() {
    const c = G.CONSOLES[S.console];
    const r = rate(S.console, S.minutes, S.players);
    const set = (k, v) => ($(`[data-s="${k}"]`).textContent = v);
    set("console", c.name);
    set("players", S.console === "vr" ? "1 headset" : S.console === "ps2" ? `${S.players} controller${S.players > 1 ? "s" : ""}` : S.players === 1 ? "Solo" : `${S.players} players`);
    set("minutes", mins(S.minutes));
    set("when", whenText());
    set("total", inr(r.amount));
    set("each", S.players > 1 ? `${inr(r.amount / S.players)} each` : "");
    const bonus = $('[data-s="bonus"]');
    bonus.hidden = !r.bonus;
    bonus.textContent = r.bonus ? `+${r.bonus} min free bonus time. You play ${mins(S.minutes + r.bonus)}.` : "";
    $("[data-bar-total]").textContent = inr(r.amount);
    $("[data-bar-when]").textContent = S.start ? whenText() : `${c.name} · ${mins(S.minutes)} · pick a time`;
    $("[data-submit]").textContent = db.live ? `Confirm booking · ${inr(r.amount)}` : "Send booking on WhatsApp";
    $("[data-bar-go]").textContent = !S.start ? "Pick time" : "Confirm";
  }

  /* ---------------- validation + submit ---------------- */
  const rules = {
    name: (v) => v.trim().length >= 2 || "Enter your name",
    phone: (v) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "")) || "Enter a 10-digit mobile number",
  };
  function check(input) {
    const rule = rules[input.name]; if (!rule) return true;
    const res = rule(input.value);
    const f = input.closest(".field");
    f.classList.toggle("is-bad", res !== true);
    $(".field__err", f).textContent = res === true ? "" : res;
    return res === true;
  }
  form.addEventListener("blur", (e) => e.target.name && rules[e.target.name] && check(e.target), true);
  form.addEventListener("input", (e) => e.target.closest(".is-bad") && check(e.target));

  // remember the customer on this device
  try {
    const me = JSON.parse(localStorage.getItem("gizze_me") || "null");
    if (me) { form.name.value = me.name || ""; form.phone.value = me.phone || ""; }
  } catch {}

  let busy = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!S.start) { toast("Pick a start time", "error"); slotsEl.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const ok = [form.name, form.phone].map(check).every(Boolean);
    if (!ok) { $(".is-bad input", form).focus(); return; }
    const phone = form.phone.value.replace(/\D/g, "").slice(-10);
    const payload = { console: S.console, starts_at: S.start, minutes: S.minutes, players: S.players, name: form.name.value.trim(), phone, notes: form.notes.value.trim() };
    try { localStorage.setItem("gizze_me", JSON.stringify({ name: payload.name, phone })); } catch {}
    const r = rate(S.console, S.minutes, S.players);

    if (!db.live) {
      const msg = [`Hi Gizze! I'd like to book:`, `${G.CONSOLES[S.console].name} · ${mins(S.minutes)} · ${$('[data-s="players"]').textContent}`, whenText(), `Total ${inr(r.amount)}`, `Name: ${payload.name}`, `Phone: ${phone}`, payload.notes ? `Note: ${payload.notes}` : ""].filter(Boolean).join("\n");
      location.href = wa(msg);
      return;
    }

    busy = true;
    const btn = $("[data-submit]");
    btn.disabled = true; btn.textContent = "Booking…";
    try {
      const res = await db.rpc("book_slot", { p: payload });
      showDone(res, payload);
    } catch (err) {
      toast(err.message || "Couldn't book. Try again.", "error");
      if (/filled|started|taken/i.test(err.message)) { S.start = null; loadSlots(); }
    } finally {
      busy = false; btn.disabled = false; renderSummary();
    }
  });

  $("[data-bar-go]").addEventListener("click", () => {
    if (!S.start) slotsEl.scrollIntoView({ behavior: "smooth", block: "center" });
    else form.requestSubmit();
  });

  /* ---------------- success ---------------- */
  const done = $("[data-done]");
  function showDone(res, p) {
    const set = (k, v) => ($(`[data-d="${k}"]`).textContent = v);
    const today = istDate() === istDate(res.starts_at);
    set("day", today ? "today" : fmtDay(res.starts_at));
    set("id", res.id);
    set("console", `${G.CONSOLES[p.console].name} · ${res.station}`);
    set("time", `${fmtDay(res.starts_at)}, ${fmtTime(res.starts_at)} – ${fmtTime(res.ends_at)}`);
    set("players", $('[data-s="players"]').textContent);
    set("amount", inr(res.amount));
    $('[data-d="wa"]').href = wa([
      `Hi Gizze! My booking *${res.id}*`,
      `${G.CONSOLES[p.console].name} · ${mins(p.minutes)}${res.bonus ? ` (+${res.bonus} min bonus)` : ""} · ${$('[data-s="players"]').textContent}`,
      `${fmtDay(res.starts_at)}, ${fmtTime(res.starts_at)}`,
      `Name: ${p.name}`,
      `Pay at arena: ${inr(res.amount)}`,
    ].join("\n"));
    if (typeof done.showModal === "function") done.showModal(); else done.setAttribute("open", "");
  }
  $("[data-again]").addEventListener("click", () => { done.close(); S.start = null; renderSummary(); loadSlots(); scrollTo({ top: 0, behavior: "smooth" }); });
  done.addEventListener("close", () => { S.start = null; renderSummary(); loadSlots(); });

  /* ---------------- go ---------------- */
  settings().then((s) => {
    if (s.bookings_open === false) {
      hint.textContent = "Online booking is paused right now. WhatsApp us to book.";
    }
  });
  renderPickers(); renderDays(); renderSummary(); loadSlots();
  setInterval(() => document.visibilityState === "visible" && !busy && !done.open && loadSlots(), 90000);
})();
