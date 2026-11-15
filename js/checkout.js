/* GIZZE STORE · checkout */
(() => {
  "use strict";
  const { CFG, StoreAPI, Cart, inr, esc, productArt, catOf, initNav, newOrderId, upiLink, orderWhatsApp } = window.Gizze;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  initNav();
  const form = $("[data-form]");

  if (Cart.lines().length === 0) { $("[data-co-empty]").hidden = false; return; }
  $("[data-co]").hidden = false;

  const arenaOnly = () => Cart.lines().some((l) => l.product.arenaOnly);
  const fulfilment = () => form.fulfilment.value;
  const deliveryFee = () => (fulfilment() === "delivery" ? CFG.deliveryFee || 0 : 0);

  function renderSummary() {
    const lines = Cart.lines();
    $("[data-sum-lines]").innerHTML = lines.map((l) => `
      <div class="sline" style="--accent:${catOf(l.product).color}">
        <div class="sline__art">${productArt(l.product)}<span>${l.qty}</span></div>
        <div class="sline__info"><p>${esc(l.product.name)}</p><small>${esc(l.product.variant || "")}</small></div>
        <b>${inr(l.product.price * l.qty)}</b>
      </div>`).join("");
    const sub = Cart.subtotal();
    const fee = deliveryFee();
    $("[data-sum-sub]").textContent = inr(sub);
    $("[data-sum-del]").textContent = fulfilment() === "pickup" ? "Pickup" : fee ? inr(fee) : "Free*";
    $("[data-sum-total]").textContent = inr(sub + fee);
    $("[data-total-btn]").textContent = inr(sub + fee);
  }

  function syncFulfilment() {
    const forcePickup = arenaOnly();
    const deliveryRadio = form.querySelector('[name=fulfilment][value=delivery]');
    deliveryRadio.disabled = forcePickup;
    if (forcePickup) form.querySelector('[name=fulfilment][value=pickup]').checked = true;
    $("[data-arena-hint]").hidden = !forcePickup;
    const isDelivery = fulfilment() === "delivery";
    $$("[data-delivery-only]").forEach((el) => {
      el.hidden = !isDelivery;
      el.querySelectorAll("input,textarea").forEach((i) => (i.required = isDelivery));
    });
    $("[data-delivery-hint]").textContent = isDelivery ? "*" + CFG.deliveryNote : `Pick up from ${CFG.pickupAddress}.`;
    $("[data-cod-label]").textContent = isDelivery ? "Cash on delivery" : "Pay at pickup";
    $("[data-cod-sub]").textContent = isDelivery ? "Pay when it arrives" : "Cash or UPI at the counter";
    renderSummary();
  }
  form.addEventListener("change", (e) => { if (e.target.name === "fulfilment") syncFulfilment(); });
  syncFulfilment();

  /* ---------- validation ---------- */
  const rules = {
    name: (v) => v.trim().length >= 2,
    phone: (v) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, "")),
    address: (v) => v.trim().length >= 8,
    pincode: (v) => /^\d{6}$/.test(v.trim()),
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

  let placing = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (placing) return;
    const fields = ["name", "phone", "address", "pincode"].map((n) => form[n]);
    const bad = fields.filter((f) => !check(f));
    if (bad.length) { bad[0].focus(); return; }

    placing = true;
    const lines = Cart.lines();
    const subtotal = Cart.subtotal();
    const fee = deliveryFee();
    const isDelivery = fulfilment() === "delivery";
    const order = {
      id: newOrderId(),
      createdAt: new Date().toISOString(),
      status: "new",
      fulfilment: fulfilment(),
      items: lines.map((l) => ({ id: l.id, name: l.product.name, variant: l.product.variant || "", price: l.product.price, qty: l.qty })),
      subtotal, deliveryFee: fee, total: subtotal + fee,
      customer: {
        name: form.name.value.trim(),
        phone: form.phone.value.trim(),
        address: isDelivery ? form.address.value.trim() : "",
        pincode: isDelivery ? form.pincode.value.trim() : "",
        notes: form.notes.value.trim(),
      },
      payment: { method: form.payment.value, status: form.payment.value === "upi" ? "awaiting" : "on_delivery", utr: "" },
    };
    await StoreAPI.placeOrder(order);
    Cart.clear();
    showDone(order);
  });

  /* ---------- confirmation ---------- */
  function showDone(o) {
    $("[data-co]").hidden = true;
    $("[data-done]").hidden = false;
    scrollTo({ top: 0 });
    $("[data-done-id]").textContent = o.id;
    $("[data-done-lead]").textContent = o.fulfilment === "pickup"
      ? `We'll have it ready at the arena. Total ${inr(o.total)}.`
      : `We'll confirm on WhatsApp and dispatch it. Total ${inr(o.total)}.`;
    $("[data-done-wa]").href = orderWhatsApp(o);

    const isUpi = o.payment.method === "upi";
    const link = isUpi ? upiLink(o.total, `Gizze order ${o.id}`) : "";
    $("[data-upi-block]").hidden = !link;
    $("[data-upi-later]").hidden = !(isUpi && !link);
    if (link) {
      $("[data-upi-amt]").textContent = inr(o.total);
      $("[data-upi-id]").textContent = CFG.upiId;
      $("[data-upi-link]").href = link;
      const qrBox = $("[data-upi-qr]");
      if (window.QRCode) {
        new QRCode(qrBox, { text: link, width: 200, height: 200, colorDark: "#07020f", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
      } else qrBox.hidden = true;
      $("[data-copy-upi]").addEventListener("click", async (ev) => {
        try { await navigator.clipboard.writeText(CFG.upiId); ev.target.textContent = "Copied"; } catch {}
      });
      $("[data-utr-form]").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const utr = ev.target.utr.value.replace(/\s/g, "");
        if (!/^[A-Za-z0-9]{6,22}$/.test(utr)) { ev.target.utr.focus(); return; }
        o.payment.utr = utr; o.payment.status = "claimed";
        await StoreAPI.updateOrder(o.id, { payment: o.payment });
        $("[data-done-wa]").href = orderWhatsApp(o);
        ev.target.innerHTML = `<p class="utr__ok">Reference ${esc(utr)} added. It's included in your WhatsApp message.</p>`;
      });
    }

    $("[data-done-recap]").innerHTML = `
      <ul>${o.items.map((i) => `<li><span>${esc(i.name)} × ${i.qty}</span><b>${inr(i.price * i.qty)}</b></li>`).join("")}</ul>
      <p><span>${o.fulfilment === "pickup" ? "Pickup at arena" : "Deliver to " + esc(o.customer.address) + ", " + esc(o.customer.pincode)}</span></p>
      <p><span>Payment</span><b>${isUpi ? "UPI" : o.fulfilment === "pickup" ? "Pay at pickup" : "Cash on delivery"}</b></p>`;
  }
})();
