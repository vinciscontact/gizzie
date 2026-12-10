/* GIZZE · checkout. Prices and stock are re-checked by place_order() in the database. */
(async () => {
  "use strict";
  const { G, db, settings, inr, esc, $, $$, wa, Cart, art, initNav } = window.Gz;
  initNav();
  const form = $("[data-form]");
  const S = await settings();
  const fee0 = +S.delivery_fee || 0;

  if (!Cart.items().length) { $("[data-co-empty]").hidden = false; return; }
  $("[data-co]").hidden = false;

  const fulfilment = () => form.fulfilment.value;
  const deliveryFee = () => (fulfilment() === "delivery" ? fee0 : 0);

  function renderSummary() {
    const items = Cart.items();
    $("[data-sum-lines]").innerHTML = items.map((l) => `
      <div class="sline">
        <div class="sline__art">${art({ name: l.p.name, images: l.p.image ? [l.p.image] : [] })}<span>${l.qty}</span></div>
        <div class="sline__info"><p>${esc(l.p.name)}</p><small>${esc(l.p.variant)}</small></div>
        <b>${inr(l.p.price * l.qty)}</b>
      </div>`).join("");
    const sub = Cart.subtotal(), fee = deliveryFee();
    $("[data-sum-sub]").textContent = inr(sub);
    $("[data-sum-del]").textContent = fulfilment() === "pickup" ? "Pickup" : fee ? inr(fee) : "Free*";
    $("[data-sum-total]").textContent = inr(sub + fee);
    $("[data-total-btn]").textContent = inr(sub + fee);
  }

  function syncFulfilment() {
    const force = Cart.arenaOnly();
    form.querySelector("[name=fulfilment][value=delivery]").disabled = force;
    if (force) form.querySelector("[name=fulfilment][value=pickup]").checked = true;
    $("[data-arena-hint]").hidden = !force;
    const isDelivery = fulfilment() === "delivery";
    $$("[data-delivery-only]").forEach((el) => {
      el.hidden = !isDelivery;
      el.querySelectorAll("input,textarea").forEach((i) => (i.required = isDelivery));
    });
    $("[data-delivery-hint]").textContent = isDelivery
      ? "*" + (S.delivery_note || "Delivery across Chennai. Any delivery charge is confirmed on WhatsApp before dispatch.")
      : `Pick up from ${G.address}.`;
    $("[data-cod-label]").textContent = isDelivery ? "Cash on delivery" : "Pay at pickup";
    $("[data-cod-sub]").textContent = isDelivery ? "Pay when it arrives" : "Cash or UPI at the counter";
    renderSummary();
  }
  form.addEventListener("change", (e) => { if (e.target.name === "fulfilment") syncFulfilment(); });
  Cart.onChange(() => { if (!Cart.items().length) location.reload(); else syncFulfilment(); });
  syncFulfilment();

  /* ---------- validation ---------- */
  const rules = {
    name: (v) => v.trim().length >= 2,
    phone: (v) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, "")),
    address: (v) => v.trim().length >= 8,
    pincode: (v) => /^[1-9]\d{5}$/.test(v.trim()),
  };
  function check(input) {
    const rule = rules[input.name];
    if (!rule || !input.required) { input.closest(".field")?.classList.remove("is-bad"); return true; }
    const ok = rule(input.value);
    input.closest(".field").classList.toggle("is-bad", !ok);
    input.setAttribute("aria-invalid", String(!ok));
    return ok;
  }
  form.phone.addEventListener("input", () => (form.phone.value = form.phone.value.replace(/\D/g, "").slice(0, 10)));
  form.pincode.addEventListener("input", () => (form.pincode.value = form.pincode.value.replace(/\D/g, "").slice(0, 6)));
  $$("input, textarea", form).forEach((i) => i.addEventListener("blur", () => i.value && check(i)));
  try {
    const me = JSON.parse(localStorage.getItem("gizze_me") || "null");
    if (me) { form.name.value = me.name || ""; form.phone.value = me.phone || ""; }
  } catch {}

  const errBox = $("[data-co-error]");
  let placing = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (placing) return;
    errBox.hidden = true;
    const bad = ["name", "phone", "address", "pincode"].map((n) => form[n]).filter((f) => !check(f));
    if (bad.length) { bad[0].focus(); return; }
    if (!db.live) { errBox.textContent = "Online orders aren't open yet. Please WhatsApp us your order."; errBox.hidden = false; return; }

    placing = true;
    const btn = $(".co__submit");
    btn.disabled = true;
    const label = btn.innerHTML;
    btn.textContent = "Placing order…";
    const payload = {
      name: form.name.value.trim(), phone: form.phone.value.trim(),
      fulfilment: fulfilment(), payment_method: form.payment.value,
      address: form.address.value.trim(), pincode: form.pincode.value.trim(), notes: form.notes.value.trim(),
      items: Cart.items().map((i) => ({ id: i.id, qty: i.qty })),
    };
    try {
      const res = await db.rpc("place_order", { p: payload });
      try { localStorage.setItem("gizze_me", JSON.stringify({ name: payload.name, phone: payload.phone })); } catch {}
      Cart.clear();
      showDone({ ...res, customer: payload });
    } catch (err) {
      errBox.textContent = err.message || "Couldn't place the order. Try again.";
      errBox.hidden = false;
      btn.disabled = false; btn.innerHTML = label; placing = false;
      renderSummary();
    }
  });

  /* ---------- confirmation ---------- */
  function orderText(o, utr) {
    return [
      `*Order ${o.id}*`,
      ...o.items.map((i) => `• ${i.name}${i.variant ? " (" + i.variant + ")" : ""} × ${i.qty} = ${inr(i.price * i.qty)}`),
      o.delivery_fee ? `Delivery: ${inr(o.delivery_fee)}` : null,
      `*Total: ${inr(o.total)}*`,
      `Payment: ${o.payment_method === "upi" ? "UPI" : o.fulfilment === "pickup" ? "Pay at pickup" : "Cash on delivery"}${utr ? " · UTR " + utr : ""}`,
      `${o.fulfilment === "pickup" ? "Pickup at arena" : "Deliver to"}: ${o.customer.name}, ${o.customer.phone}`,
      o.fulfilment === "delivery" ? `${o.customer.address}, ${o.customer.pincode}` : null,
    ].filter(Boolean).join("\n");
  }
  function showDone(o) {
    $("[data-co]").hidden = true;
    $("[data-done]").hidden = false;
    scrollTo({ top: 0 });
    $("[data-done-id]").textContent = o.id;
    $("[data-done-lead]").textContent = o.fulfilment === "pickup"
      ? `We've got it. We'll have it ready at the arena. Total ${inr(o.total)}.`
      : `We've got it. We'll confirm on WhatsApp and dispatch it. Total ${inr(o.total)}.`;
    $("[data-done-wa]").href = wa(orderText(o));

    const isUpi = o.payment_method === "upi";
    const link = isUpi && S.upi_id ? `upi://pay?${new URLSearchParams({ pa: S.upi_id, pn: S.upi_name || "Gizze Gaming Arena", am: o.total.toFixed(2), cu: "INR", tn: `Gizze ${o.id}` })}` : "";
    $("[data-upi-block]").hidden = !link;
    $("[data-upi-later]").hidden = !(isUpi && !link);
    if (link) {
      $("[data-upi-amt]").textContent = inr(o.total);
      $("[data-upi-id]").textContent = S.upi_id;
      $("[data-upi-link]").href = link;
      const qrBox = $("[data-upi-qr]");
      const drawQr = () => window.QRCode
        ? new QRCode(qrBox, { text: link, width: 200, height: 200, colorDark: "#04060d", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M })
        : (qrBox.hidden = true);
      window.QRCode ? drawQr() : addEventListener("load", drawQr, { once: true });
      $("[data-copy-upi]").addEventListener("click", async (ev) => {
        try { await navigator.clipboard.writeText(S.upi_id); ev.target.textContent = "Copied"; } catch {}
      });
      $("[data-utr-form]").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const utr = ev.target.utr.value.replace(/\s/g, "");
        if (!/^[A-Za-z0-9]{6,30}$/.test(utr)) { ev.target.utr.focus(); return; }
        try {
          await db.rpc("add_utr", { p_id: o.id, p_phone: o.customer.phone, p_utr: utr });
          $("[data-done-wa]").href = wa(orderText(o, utr));
          ev.target.innerHTML = `<p class="utr__ok">Reference ${esc(utr)} saved. We'll match it and confirm.</p>`;
        } catch (err) { ev.target.utr.setCustomValidity(err.message); ev.target.utr.reportValidity(); }
      });
    }

    $("[data-done-recap]").innerHTML = `
      <ul>${o.items.map((i) => `<li><span>${esc(i.name)} × ${i.qty}</span><b>${inr(i.price * i.qty)}</b></li>`).join("")}</ul>
      <p><span>${o.fulfilment === "pickup" ? "Pickup at arena" : "Deliver to " + esc(o.customer.address) + ", " + esc(o.customer.pincode)}</span></p>
      <p><span>Payment</span><b>${isUpi ? "UPI" : o.fulfilment === "pickup" ? "Pay at pickup" : "Cash on delivery"}</b></p>`;
  }
})();
