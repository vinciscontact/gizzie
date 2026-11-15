/* =========================================================
   GIZZE STORE · catalog + shop settings
   ---------------------------------------------------------
   Products marked `sample: true` are PLACEHOLDERS until the
   real accessories list and cafe menu arrive. Replace them
   here (or, once the admin backend exists, from the dashboard).
   ========================================================= */
window.GIZZE_CONFIG = {
  shopName: "Gizze Gaming Arena",
  whatsapp: "918939307821",          // orders are sent here
  phoneDisplay: "+91 89393 07821",
  // UPI ID (VPA) that receives payments, e.g. "gizze@okicici".
  // Leave empty until confirmed: UPI orders then get a payment
  // request on WhatsApp instead of a QR code.
  upiId: "",
  upiName: "Gizze Gaming Arena",
  deliveryFee: 0,                     // ₹; 0 = free / confirmed on WhatsApp
  deliveryNote: "Delivery across Chennai. Charges, if any, are confirmed on WhatsApp before dispatch.",
  pickupAddress: "1, Armenian St, Mannadi, Chennai 600001",
  currency: "₹",
};

window.GIZZE_CATEGORIES = [
  { id: "all", name: "All" },
  { id: "controllers", name: "Controllers", icon: "i-pad", color: "#ff3cc7" },
  { id: "headsets", name: "Headsets", icon: "i-head", color: "#22d3ff" },
  { id: "accessories", name: "Accessories", icon: "i-bolt", color: "#ffc21a" },
  { id: "snacks", name: "Snacks & drinks", icon: "i-cup", color: "#c04bff" },
];

window.GIZZE_PRODUCTS = [
  {
    id: "ps5-pad-white", sample: true, category: "controllers",
    name: "PS5 Wireless Controller", variant: "White",
    price: 5999, mrp: 6390, stock: 6, tags: ["bestseller"],
    desc: "Haptic feedback, adaptive triggers and a built-in mic. The same pad we use on the arena floor.",
    image: "",
  },
  {
    id: "ps4-pad-black", sample: true, category: "controllers",
    name: "PS4 Wireless Controller", variant: "Jet Black",
    price: 3499, mrp: 4490, stock: 4, tags: [],
    desc: "Touch pad, light bar and a battery that lasts a long squad night.",
    image: "",
  },
  {
    id: "dual-dock", sample: true, category: "accessories",
    name: "Dual Controller Charging Dock", variant: "PS5",
    price: 1299, mrp: 1799, stock: 10, tags: ["new"],
    desc: "Drop two controllers in, walk away. LED shows when they're full.",
    image: "",
  },
  {
    id: "thumb-grips", sample: true, category: "accessories",
    name: "Thumb Grip Caps", variant: "8-pack",
    price: 299, mrp: 399, stock: 25, tags: [],
    desc: "Better grip and aim for long sessions. Fits PS4 and PS5 sticks.",
    image: "",
  },
  {
    id: "usb-c-cable", sample: true, category: "accessories",
    name: "Braided USB-C Cable", variant: "3 m",
    price: 349, mrp: 499, stock: 30, tags: [],
    desc: "Long enough to play while charging from across the couch.",
    image: "",
  },
  {
    id: "neon-skin", sample: true, category: "accessories",
    name: "Neon Console Skin", variant: "PS5 Disc",
    price: 799, mrp: 999, stock: 8, tags: ["new"],
    desc: "Vinyl wrap in our synthwave colours. Bubble-free, removable.",
    image: "",
  },
  {
    id: "headset-rgb", sample: true, category: "headsets",
    name: "Over-ear Gaming Headset", variant: "RGB · 7.1",
    price: 1999, mrp: 2999, stock: 7, tags: ["bestseller"],
    desc: "Big drivers, soft cushions and a flip-to-mute mic. Hear the footsteps first.",
    image: "",
  },
  {
    id: "headset-lite", sample: true, category: "headsets",
    name: "Lightweight Gaming Headset", variant: "3.5 mm",
    price: 999, mrp: 1499, stock: 12, tags: [],
    desc: "Light enough to forget you're wearing it. Works with controller audio jacks.",
    image: "",
  },
  {
    id: "nachos", sample: true, category: "snacks", arenaOnly: true,
    name: "Nachos & Salsa", variant: "Regular",
    price: 149, stock: 99, tags: [],
    desc: "Crunchy, cheesy, controller-safe if you're careful.",
    image: "",
  },
  {
    id: "masala-fries", sample: true, category: "snacks", arenaOnly: true,
    name: "Masala Fries", variant: "Regular",
    price: 119, stock: 99, tags: ["bestseller"],
    desc: "Hot, spicy, gone in one loading screen.",
    image: "",
  },
  {
    id: "cold-coffee", sample: true, category: "snacks", arenaOnly: true,
    name: "Cold Coffee", variant: "300 ml",
    price: 129, stock: 99, tags: [],
    desc: "Fuel for the third hour.",
    image: "",
  },
  {
    id: "energy-drink", sample: true, category: "snacks", arenaOnly: true,
    name: "Energy Drink", variant: "250 ml can",
    price: 120, stock: 99, tags: [],
    desc: "Chilled. For when the squad wants one more match.",
    image: "",
  },
];
