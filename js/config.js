/* =========================================================
   GIZZE · shared config
   ---------------------------------------------------------
   SUPA_URL and SUPA_KEY are PUBLIC by design. The publishable
   key only reaches what the row policies in sql/schema.sql
   allow. Never put the database password or a service_role
   key in this file.

   Empty URL = the site still works: rates come from RATES
   below, the store shows "coming soon", and booking falls back
   to WhatsApp.
   ========================================================= */
window.GIZZE = {
  SUPA_URL: "https://bolcrgmaaxmmeqfqbehw.supabase.co",
  SUPA_KEY: "sb_publishable_Rbwkdy8B9J5VALqVUPc6Vw_4BzGuJqT",

  whatsapp: "917397349924",       // slot booking + orders
  phone: "918939307821",          // calls
  phoneDisplay: "+91 89393 07821",
  whatsappDisplay: "+91 73973 49924",
  instagram: "https://www.instagram.com/gizze.verse/",
  address: "2nd Floor, 1st Armenian St, Mannadi, Chennai 600001",
  addressShort: "Mannadi, Chennai",
  landmark: "400 m from Mannadi Metro",
  maps: "https://maps.google.com/?q=Gizze+Gaming+Arena+Armenian+Street+Mannadi+Chennai",
  hours: { open: "10:00", close: "23:00" },

  /* Rate card · Dec 2026 poster. Totals for the whole group.
     Mirrors the `rates` table so pages render before (or without) the database. */
  CONSOLES: {
    ps5:    { name: "PS5",     sub: "4K · DualSense", players: [1, 2, 3, 4], minutes: [30, 60, 120, 180] },
    ps4pro: { name: "PS4 Pro", sub: "Bonus time on every hour", players: [1, 2, 3, 4], minutes: [30, 60, 120, 180] },
    ps2:    { name: "PS2",     sub: "Retro classics", players: [1, 2, 3, 4], minutes: [60, 120, 180] },
    vr:     { name: "VR",      sub: "One headset", players: [1], minutes: [15, 30, 45] },
  },
  RATES: (() => {
    const card = {
      30: [60, 100, 120, 120], 60: [100, 150, 210, 240],
      120: [200, 300, 420, 480], 180: [299, 400, 540, 599],
    };
    const bonus = { 60: 10, 120: 15, 180: 20 };
    const r = {};
    for (const c of ["ps5", "ps4pro"]) for (const m in card) card[m].forEach((amt, i) => {
      r[`${c}:${m}:${i + 1}`] = { amount: amt, bonus: c === "ps4pro" ? bonus[m] || 0 : 0 };
    });
    for (const m of [60, 120, 180]) for (let p = 1; p <= 4; p++) r[`ps2:${m}:${p}`] = { amount: 69 * p * (m / 60), bonus: 0 };
    r["vr:15:1"] = { amount: 150, bonus: 0 };
    r["vr:30:1"] = { amount: 249, bonus: 0 };
    r["vr:45:1"] = { amount: 349, bonus: 0 };
    return r;
  })(),
};
