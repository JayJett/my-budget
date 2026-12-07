/* Phase 14A "Indigo Expressive" mockups. Every figure comes from the synthetic Aroha & Sam household
   (docs/phase-14a/tools/household.mjs) as calculated by the real app engine (js/model/calc.js) on
   Mon 7 Dec 2026. Nothing here is real data and nothing here is app code. */
const q = new URLSearchParams(location.search);
const S = q.get("s") || "home";
document.documentElement.dataset.theme = q.get("t") === "dark" ? "dark" : "light";

/* ---------- icons ---------- */
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const P = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z", pie: "M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z",
  basket: "M4 9h16l-1.6 10.2a1 1 0 0 1-1 .8H6.6a1 1 0 0 1-1-.8zM9 9l3-5 3 5", target: circ(12, 12, 9) + circ(12, 12, 5) + circ(12, 12, 1.2),
  chart: "M5 20V11M11 20V5M17 20v-7M3 20h18", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6 6 18",
  bell: "M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0", chev: "M9 6l6 6-6 6", back: "M15 6l-6 6 6 6",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6", check: "M5 12.5l4.5 4.5L19 7",
  alert: "M12 8.5v4.5M12 16.4v.1M10.3 3.9 2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  shield: "M12 3 4.5 6v6c0 4.4 3.2 7.8 7.5 9 4.3-1.2 7.5-4.6 7.5-9V6z", plane: "M2.5 12.5 21 4l-6.5 17-3-7.5z M11.5 13.5 21 4",
  house: "M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-5h4v5", sofa: "M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 17v2M18 17v2",
  camera: "M4 8h3l2-3h6l2 3h3v11H4z" + circ(12, 13, 3.4), bike: circ(6, 16, 3.5) + circ(18, 16, 3.5) + "M6 16l4-8h5l3 8M8 6h3M12 16l3.3-8",
  car: "M5 16v-4l2-5h10l2 5v4M3 16h18v3H3zM7.5 13.5h.01M16.5 13.5h.01", bolt: "M13 2 4.5 14h7l-1 8 8.5-12h-7z",
  wifi: "M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01", phone: "M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2",
  cart: "M3 4h2l2.5 11h11L21 7H6.2M9 20h.01M18 20h.01", fuel: "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 2v7a1.5 1.5 0 0 0 3 0V8l-3-3",
  tv: "M3 6h18v12H3zM8 21h8M9 3l3 3 3-3", wallet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-4v4M16.5 13.5h.01",
  piggy: "M5 11a7 6 0 0 1 13-2h2v4h-2a7 6 0 0 1-3 4v3h-3v-2H9v2H6v-3a6 6 0 0 1-1-6z", trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  leaf: "M5 21c0-9 5-15 15-16-1 10-7 15-15 16zM5 21l8-8", card: "M3 6h18v12H3zM3 10h18M7 15h3", grad: "M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z", info: circ(12, 12, 9) + "M12 11v5M12 7.8h.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4", arrow: "M5 12h14M13 6l6 6-6 6", umbrella: "M3 12a9 9 0 0 1 18 0zM12 12v6.5a2 2 0 0 0 4 0",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" + circ(12, 12, 3), bank: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
  building: "M5 21V5l7-3 7 3v16M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4", briefcase: "M3 8h18v12H3zM8 8V5h8v3M3 13h18",
  key: circ(8, 15, 4) + "M11 12l9-9M17 6l3 3", heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  drop: "M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  sparkle: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6", bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  more: "M5 12h.01M12 12h.01M19 12h.01", flag: "M5 21V4h11l-2 4 2 4H5",
};
const I = (n, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

/* ---------- money ---------- */
const fm = (n, c = false) => (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-NZ", { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 });
const pct = (a, b) => Math.round((a / b) * 100);

/* ---------- the household (from the real engine, see header) ---------- */
const PAY = 4500, PAY_A = 2400, PAY_S = 2100;
const ALLOC = [
  { k: "bills", name: "Bills & spending", who: "Joint", role: "Bills and everyday costs", amt: 1842, a: 960, s: 882, c: "var(--c-bills)", ic: "receipt", note: "Covers $1,716 of expenses" },
  { k: "safety", name: "Emergency fund", who: "Joint", role: "Safety net", amt: 294, a: 168, s: 126, c: "var(--c-safety)", ic: "shield", note: "Fund is 64% full" },
  { k: "goals", name: "Joint goals", who: "Joint", role: "Saving for goals", amt: 405, a: 216, s: 189, c: "var(--c-goals)", ic: "target", note: "Japan trip, House deposit" },
  { k: "invest", name: "Investments", who: "Joint", role: "Investing", amt: 360, a: 192, s: 168, c: "var(--c-invest)", ic: "trend", note: "Into Shared ETFs" },
  { k: "as", name: "Aroha’s spending", who: "Aroha", role: "Personal spending", amt: 504, a: 504, s: 0, c: "var(--c-aroha)", ic: "wallet", note: "Personal" },
  { k: "ag", name: "Aroha’s goals", who: "Aroha", role: "Personal goals", amt: 192, a: 192, s: 0, c: "var(--c-aroha)", ic: "target", note: "Camera", stripe: true },
  { k: "ss", name: "Sam’s spending", who: "Sam", role: "Personal spending", amt: 462, a: 0, s: 462, c: "var(--c-sam)", ic: "wallet", note: "Personal" },
  { k: "sg", name: "Sam’s goals", who: "Sam", role: "Personal goals", amt: 147, a: 0, s: 147, c: "var(--c-sam)", ic: "target", note: "Bike", stripe: true },
];
const UNASSIGNED = 294, UN_A = 168, UN_S = 126, PLANNED = 4206;
const EXP = { planned: 1716.46, alloc: 1842, spare: 125.54, fixed: 1212.92, flex: 460, year: 43.54 };
const BILLS = [
  { n: "Rent", ic: "house", t: "Fixed", amt: 525, per: "weekly", fn: 1050 }, { n: "Power", ic: "bolt", t: "Fixed", amt: 180, per: "monthly", fn: 83.08 },
  { n: "Internet", ic: "wifi", t: "Fixed", amt: 85, per: "monthly", fn: 39.23 }, { n: "Phones", ic: "phone", t: "Fixed", amt: 60, per: "monthly", fn: 27.69 },
  { n: "Streaming", ic: "tv", t: "Fixed", amt: 28, per: "monthly", fn: 12.92 }, { n: "Groceries", ic: "cart", t: "Flexible", amt: 160, per: "weekly", fn: 320 },
  { n: "Petrol", ic: "fuel", t: "Flexible", amt: 70, per: "weekly", fn: 140 },
];
const GOALS = {
  ef: { n: "Emergency fund", saved: 9600, target: 15000, status: "On course for Aug 2027", per: 294, ic: "shield", who: "Joint", bg: "var(--p-butter)", c: "var(--c-safety)" },
  japan: { n: "Japan trip", saved: 3400, target: 8000, status: "On track for Sep 2027", per: 243, ic: "plane", who: "Joint", deadline: "Sep 2027" },
  house: { n: "House deposit", saved: 18400, target: 60000, status: "On course for Oct 2036", per: 162, ic: "house", who: "Joint", bg: "var(--p-sky)", c: "var(--c-bills)" },
  couch: { n: "New couch", saved: 2400, target: 2400, status: "Reached", per: 0, ic: "sofa", who: "Joint", bg: "var(--p-mint)", c: "var(--good)" },
  camera: { n: "Camera", saved: 650, target: 1800, status: "On course for Mar 2027", per: 192, ic: "camera", who: "Aroha", bg: "var(--p-mint)", c: "var(--c-aroha)" },
  bike: { n: "Bike", saved: 2100, target: 3000, status: "On course for Mar 2027", per: 147, ic: "bike", who: "Sam", bg: "var(--p-peach)", c: "var(--c-sam)" },
};
const NW = { net: 404340, assets: 926790, owed: 522450, est: 794000, prop: 780000, loan: 512400, equity: 267600 };
const NW_GROUPS = [
  { n: "Property", v: 780000, c: "var(--w-prop)" }, { n: "KiwiSaver", v: 69700, c: "var(--w-ks)" }, { n: "Cash & savings", v: 48890, c: "var(--w-cash)" },
  { n: "Investments", v: 14200, c: "var(--w-inv)" }, { n: "Other", v: 14000, c: "var(--w-other)" },
];

/* ---------- building blocks ---------- */
const TABS = [["home", "Home", "home"], ["budget", "Budget", "pie"], ["expenses", "Expenses", "basket"], ["goals", "Goals", "target"], ["wealth", "Wealth", "chart"]];
const FAB = { home: "Add", budget: "Allocation", expenses: "Expense", goals: "Goal", wealth: "Asset or debt" };
const appbar = (hh = "Aroha & Sam", av = "A") => `<header class="appbar"><div class="hh"><span class="hh-badge">${I("home")}</span>${hh}<svg class="i" viewBox="0 0 24 24" style="width:16px;height:16px;color:var(--ink-3)"><path d="M7 10l5 5 5-5"/></svg></div><span class="sp"></span><button class="icon-btn" aria-label="Reminders">${I("bell")}</button><span class="avatar">${av}</span></header>`;
const nav = tab => `<nav class="nav" aria-label="Main">${TABS.map(([k, l, ic]) => `<a class="${k === tab ? "on" : ""}" ${k === tab ? 'aria-current="page"' : ""}><span class="pip">${I(ic)}</span>${l}</a>`).join("")}</nav>`;
const fab = (tab, mode = "label") => mode === "none" ? "" : mode === "open" ? `<button class="fab round open" aria-label="Close add menu" aria-expanded="true">${I("x")}</button>`
  : mode === "round" ? `<button class="fab round" aria-label="Add ${FAB[tab].toLowerCase()}">${I("plus")}</button>` : `<button class="fab" aria-label="Add ${FAB[tab].toLowerCase()}">${I("plus")}${FAB[tab]}</button>`;
const shell = (tab, body, o = {}) => `<div class="screen">${o.appbar ?? appbar()}${body}</div>${nav(tab)}${fab(tab, o.fab)}${o.overlay || ""}`;
const sheet = (title, body, o = {}) => `<div class="scrim"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}" style="${o.style || ""}"><div class="grab"></div><div class="sheet-h">${o.back ? `<button class="x" aria-label="Back">${I("back")}</button>` : ""}<h3>${title}</h3><button class="x" aria-label="Close">${I("x")}</button></div>${body}</section>`;
const ring = (p, size, sw, color, inner = "", track = "var(--sunken)") => { const r = (size - sw) / 2, C = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${sw}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(C * Math.min(p, 100)) / 100} ${C}"/></svg><div class="c">${inner}</div></div>`; };
const swatch = a => `<span class="dot ${a.stripe ? "stripes" : ""}" style="background-color:${a.c}"></span>`;
const stackBar = (o = {}) => `<div class="stack" role="img" aria-label="Plan for $4,500 pay: ${ALLOC.map(a => `${a.name} ${fm(a.amt)}`).join(", ")}, not yet assigned $294">${ALLOC.map(a => `<i class="${a.stripe ? "stripes" : ""} ${o.sel ? (o.sel === a.k ? "sel" : "dim") : ""}" style="flex:${a.amt};background-color:${a.c}"></i>`).join("")}<i class="hatch ${o.sel ? "dim" : ""}" style="flex:${UNASSIGNED}"></i></div>`;
const groups = () => { const j = 2901, a = 696, s = 609; const g = (f, l, c) => `<div style="flex:${f};border-top:2px solid ${c};padding-top:5px;margin-right:3px;font-size:11.5px;font-weight:700;color:var(--ink-2);white-space:nowrap;overflow:hidden">${l}</div>`;
  return `<div style="display:flex;margin-top:8px">${g(j, `Joint · ${fm(j)}`, "var(--ink-3)")}${g(a, "Aroha", "var(--c-aroha)")}${g(s, "Sam", "var(--c-sam)")}${g(UNASSIGNED, "", "var(--c-unassigned)")}</div>`; };

/* ================= HOME ================= */
function home(o = {}) {
  const body = `
  <div class="titlerow" style="margin-bottom:12px"><div><div class="sub" style="margin:0 0 2px">Monday 7 December</div><h1>Kia ora, Aroha</h1></div></div>
  <section style="background:var(--hero);color:var(--hero-ink);border-radius:var(--r-hero);padding:20px;position:relative;overflow:hidden">
    <svg style="position:absolute;right:-50px;top:-50px;opacity:.16" width="220" height="220" viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="100" fill="none" stroke="#fff" stroke-width="2"/><circle cx="110" cy="110" r="70" fill="none" stroke="#fff" stroke-width="2"/><circle cx="110" cy="110" r="40" fill="none" stroke="#fff" stroke-width="2"/></svg>
    <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:13px;font-weight:700;color:var(--hero-ink-2)">NEXT PAYDAY · AROHA</span><span class="chip" style="background:rgba(255,255,255,.18);color:#fff">${I("cal")}in 3 days</span></div>
    <div style="display:flex;align-items:flex-end;gap:12px;margin-top:10px"><div class="big" style="color:#fff">$2,400</div><div style="padding-bottom:4px;font-weight:650;color:var(--hero-ink-2)">Thu 10 Dec</div></div>
    <div style="margin-top:18px;display:flex;justify-content:space-between;font-size:13.5px;font-weight:650"><span>Plan for this pay</span><span class="num">$2,232 planned · $168 spare</span></div>
    <div class="stack thin" style="margin-top:8px;background:var(--hero-track)"><i style="flex:2232;background:#fff"></i><i style="flex:168;background:repeating-linear-gradient(135deg,rgba(255,255,255,.55) 0 3px,transparent 3px 6px)"></i></div>
    <div style="font-size:12.5px;color:var(--hero-ink-2);margin-top:8px">93% of Aroha’s pay has a job. This is a plan: nothing has been moved yet.</div>
    <button class="btn light" style="margin-top:16px">Open payday plan ${I("arrow")}</button>
  </section>
  <div class="card" style="margin-top:12px;display:flex;align-items:center;gap:12px;padding:14px 16px"><span class="ico" style="background:var(--p-peach);color:var(--c-sam)">${I("cal")}</span><div style="flex:1"><b>Sam · Thu 17 Dec</b><div class="muted" style="font-size:13px">$2,100 · 94% planned</div></div>${I("chev", "chev")}</div>
  <h2>This fortnight <small>per fortnight</small></h2>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    ${tile("pie", "Planned", fm(PLANNED), `of ${fm(PAY)} pay`, ring(93, 44, 6, "var(--brand)", `<span style="font-size:11px">93%</span>`))}
    ${tile("sparkle", "Not assigned", fm(UNASSIGNED), "Aroha $168 · Sam $126", "", "var(--warn-soft)", "var(--warn)")}
    ${tile("basket", "Expenses", "$1,716", `<span class="chip good" style="height:22px;font-size:12px">${I("check")}Covered</span>`, "")}
    ${tile("target", "Goals saved", "$36,550", "41% of $90,200", ring(41, 44, 6, "var(--c-goals)", `<span style="font-size:11px">41%</span>`))}
  </div>
  <h2>Needs a look <small>2</small></h2>
  <div class="card" style="padding:4px 16px">
    <div class="row"><span class="ico" style="background:var(--warn-soft);color:var(--warn)">${I("sparkle")}</span><div class="t"><b>Give $294 a job</b><small>Part of each pay isn’t in the plan</small></div>${I("chev", "chev")}</div>
    <div class="row"><span class="ico" style="background:var(--bad-soft);color:var(--bad)">${I("car")}</span><div class="t"><b>Car rego is $16 behind</b><small>Set aside $7 more each fortnight</small></div>${I("chev", "chev")}</div>
  </div>
  <h2>Yearly bills coming up</h2>
  <div class="card" style="padding:4px 16px">
    <div class="row">${ring(84, 40, 5, "var(--x-year)")}<div class="t"><b>Car insurance · Feb</b><small>$860 of $1,020 set aside</small></div><span class="chip good">${I("check")}On track</span></div>
    <div class="row">${ring(63, 40, 5, "var(--bad)")}<div class="t"><b>Car rego · Mar</b><small>$70 of $112 set aside</small></div><span class="chip bad">${I("alert")}Behind</span></div>
  </div>`;
  return shell("home", body, o);
}
function tile(ic, k, v, sub, right = "", bg = "", fg = "") {
  return `<div class="card" style="padding:14px;border-radius:var(--r-tile);${bg ? `background:${bg};` : ""}"><div style="display:flex;justify-content:space-between;align-items:flex-start;min-height:44px"><span class="ico" style="width:34px;height:34px;border-radius:11px;${fg ? `color:${fg};background:var(--surface)` : ""}">${I(ic)}</span>${right}</div>
  <div class="kicker" style="margin-top:8px;${fg ? `color:${fg}` : ""}">${k}</div><div style="font-size:24px;font-weight:800;letter-spacing:-.02em" class="num">${v}</div><div class="muted" style="font-size:12.5px;margin-top:2px">${sub}</div></div>`;
}
function quickAdd() {
  const opt = (ic, t, s, bg, fg) => `<button class="card" style="text-align:left;padding:16px;border-radius:var(--r-tile);background:${bg};box-shadow:none;display:flex;flex-direction:column;gap:10px;min-height:128px"><span class="ico" style="background:var(--surface);color:${fg}">${I(ic)}</span><b style="font-size:16px">${t}</b><span class="muted" style="font-size:12.5px;margin-top:-6px">${s}</span></button>`;
  return sheet("Add to your plan", `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    ${opt("receipt", "Expense", "A regular bill or cost", "var(--p-sky)", "var(--c-bills)")}
    ${opt("target", "Goal", "Something to save for", "var(--p-rose)", "var(--c-goals)")}
    ${opt("pie", "Allocation", "A new place for pay", "var(--p-lilac)", "var(--c-invest)")}
    ${opt("bank", "Asset or debt", "Account, KiwiSaver, home, loan", "var(--p-mint)", "var(--c-aroha)")}
  </div><p class="note" style="margin-top:14px">${I("info")}Moni plans where pay goes. It doesn’t record purchases.</p>`, { style: "padding-bottom:calc(var(--nav-h) + 92px)" });
}

/* ================= BUDGET: concept B (recommended) ================= */
function budgetHero(o = {}) {
  return `<section class="card" style="border-radius:var(--r-hero);padding:20px">
    <div class="hero-head" style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="kicker">Pay each fortnight</div><div class="big" style="margin-top:6px">$4,500</div></div>
    <div class="hero-chips" style="display:flex;flex-direction:column;gap:6px;align-items:flex-end"><span class="chip"><span class="dot" style="background:var(--c-aroha);border-radius:50%"></span>Aroha $2,400</span><span class="chip"><span class="dot" style="background:var(--c-sam);border-radius:50%"></span>Sam $2,100</span></div></div>
    <div style="margin-top:18px">${stackBar(o)}${groups()}</div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:14px;padding:12px 14px;border-radius:var(--r-inner);background:var(--warn-soft)">
      <span class="dot hatch" style="width:16px;height:16px;border-radius:5px"></span><div style="flex:1;min-width:0;font-size:14px"><b style="color:var(--warn)">$294 not assigned</b><div class="muted" style="font-size:12.5px">Aroha $168 · Sam $126 · 93% planned</div></div><span class="pill-btn" style="height:36px;background:var(--surface);color:var(--warn)">Assign</span></div>
  </section>`;
}
function allocCard(a, wide) {
  const p = (a.amt / PAY * 100).toFixed(0);
  if (wide) return `<div class="card" style="grid-column:1/-1;border-radius:var(--r-tile);padding:16px;box-shadow:inset 4px 0 0 ${a.c}, var(--shadow-1)">
    <div style="display:flex;align-items:center;gap:12px"><span class="ico" style="background:color-mix(in srgb, ${a.c} 16%, transparent);color:${a.c}">${I(a.ic)}</span><div style="flex:1"><b style="font-size:16px">${a.name}</b><div class="muted" style="font-size:12.5px">${a.who} · ${a.role}</div></div><div style="text-align:right"><div style="font-size:22px;font-weight:800" class="num">${fm(a.amt)}</div><div class="faint" style="font-size:12px;font-weight:650">${p}% of pay</div></div></div>
    <div class="stack thin" style="margin-top:14px"><i style="flex:${EXP.fixed};background:var(--x-fixed)"></i><i style="flex:${EXP.flex};background:var(--x-flex)"></i><i style="flex:${EXP.year};background:var(--x-year)"></i><i style="flex:${EXP.spare}" class="hatch"></i></div>
    <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:12.5px"><span class="muted">Expenses <b class="num" style="color:var(--ink)">$1,716.46</b></span><span class="chip good" style="height:22px;font-size:12px">${I("check")}$125.54 spare</span></div></div>`;
  return `<div class="card" style="border-radius:var(--r-tile);padding:14px;box-shadow:inset 0 4px 0 ${a.c}, var(--shadow-1)">
    <div style="display:flex;justify-content:space-between;align-items:center"><span class="ico ${a.stripe ? "" : ""}" style="width:34px;height:34px;border-radius:11px;background:color-mix(in srgb, ${a.c} 16%, transparent);color:${a.c}">${I(a.ic)}</span><span class="chip" style="height:22px;font-size:11.5px">${a.who}</span></div>
    <div style="font-weight:700;margin-top:10px;font-size:14.5px">${a.name}</div><div style="display:flex;align-items:baseline;gap:6px"><span style="font-size:21px;font-weight:800" class="num">${fm(a.amt)}</span><span class="faint" style="font-size:12px;font-weight:650">${p}%</span></div>
    <div class="muted" style="font-size:12px;margin-top:2px">${a.note}</div></div>`;
}
function budget(o = {}) {
  const body = `
  <div class="titlerow"><h1>Budget</h1><span class="pill-btn outline">${I("sliders")}Rebalance</span></div>
  <div class="seg sm" style="margin-bottom:14px"><span>Week</span><span class="on">Fortnight</span><span>Month</span></div>
  ${budgetHero(o)}
  <h2>Where it goes <small>8 allocations</small></h2>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${ALLOC.map((a, i) => allocCard(a, i === 0)).join("")}</div>
  <div class="card" style="margin-top:12px;display:flex;align-items:center;gap:12px;padding:14px 16px"><span class="ico">${I("cal")}</span><div style="flex:1"><b>Payday plan</b><div class="muted" style="font-size:13px">What to move where on Thu 10 Dec</div></div>${I("chev", "chev")}</div>
  <h2>More about this plan</h2>
  <div class="card" style="padding:4px 16px">${["Pay details|Aroha, Sam · fortnightly", "Fair split|How shared costs compare to pay", "Money flow|Pay → allocations → expenses"].map(r => { const [a, b] = r.split("|"); return `<div class="row"><div class="t"><b>${a}</b><small>${b}</small></div>${I("chev", "chev")}</div>`; }).join("")}</div>`;
  return shell("budget", body, o);
}
function allocDetail() {
  const a = ALLOC[0];
  return sheet("Bills & spending", `
    <div style="display:flex;align-items:flex-end;gap:10px"><div class="big" style="font-size:40px">$1,842</div><div class="muted" style="padding-bottom:4px;font-weight:650">per fortnight · 41% of pay</div></div>
    <div style="margin-top:6px"><span class="chip">${I("users")}Joint</span> <span class="chip brand">Pays for expenses</span></div>
    <div class="kicker" style="margin-top:18px">Who puts in</div>
    <div class="row" style="min-height:44px"><span class="dot" style="background:var(--c-aroha);border-radius:50%"></span><div class="t"><b>Aroha</b></div><div class="v">$960<small>40% of pay</small></div></div>
    <div class="row" style="min-height:44px"><span class="dot" style="background:var(--c-sam);border-radius:50%"></span><div class="t"><b>Sam</b></div><div class="v">$882<small>42% of pay</small></div></div>
    <div class="kicker" style="margin-top:14px">What it covers</div>
    <div class="stack thin" style="margin-top:10px"><i style="flex:${EXP.fixed};background:var(--x-fixed)"></i><i style="flex:${EXP.flex};background:var(--x-flex)"></i><i style="flex:${EXP.year};background:var(--x-year)"></i><i style="flex:${EXP.spare}" class="hatch"></i></div>
    <div class="legend"><div><span class="dot" style="background:var(--x-fixed)"></span>Fixed bills<b>$1,212.92</b></div><div><span class="dot" style="background:var(--x-flex)"></span>Flexible<b>$460.00</b></div><div><span class="dot" style="background:var(--x-year)"></span>Yearly bills<b>$43.54</b></div><div><span class="dot hatch"></span>Spare<b>$125.54</b></div></div>
    <p class="note" style="margin-top:14px">${I("info")}A plan for each payday. Moni doesn’t move money: you move it in your bank.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px"><button class="btn ghost">${I("edit")}Edit details</button><button class="btn">${I("sliders")}Change amount</button></div>`, { style: "top:250px" });
}

/* ================= BUDGET concept A: ring ================= */
function budgetA() {
  const size = 236, sw = 34, r = (size - sw) / 2, C = 2 * Math.PI * r; let off = 0; const gap = 3;
  const segs = [...ALLOC.map(a => ({ v: a.amt, c: a.c, k: a.k, stripe: a.stripe })), { v: UNASSIGNED, c: "url(#hatch)", k: "un" }].map(s => { const len = (s.v / PAY) * C; const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.c}" stroke-width="${s.k === "bills" ? sw + 8 : sw}" stroke-dasharray="${Math.max(len - gap, 2)} ${C}" stroke-dashoffset="${-off}" ${s.stripe ? 'opacity=".72"' : ""}/>`; off += len; return el; }).join("");
  const body = `
  <div class="titlerow"><h1>Budget</h1><span class="pill-btn outline">${I("sliders")}Rebalance</span></div>
  <section class="card" style="border-radius:var(--r-hero);padding:20px;text-align:center">
    <div class="ring" style="width:${size}px;height:${size}px;margin:0 auto"><svg width="${size}" height="${size}" style="overflow:visible" role="img" aria-label="Allocation ring"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="none"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--c-unassigned)" stroke-width="3"/></pattern></defs>${segs}</svg>
    <div class="c"><div class="faint" style="font-size:12px;font-weight:700">BILLS & SPENDING</div><div style="font-size:30px;letter-spacing:-.03em">$1,842</div><div class="muted" style="font-size:12.5px;font-weight:650">41% of $4,500</div></div></div>
    <p class="muted" style="font-size:13px;margin:14px 0 0">Tap a slice or a row. 93% planned · <b style="color:var(--warn)">$294 not assigned</b></p>
  </section>
  <div class="card" style="margin-top:12px;padding:4px 16px">${ALLOC.map(a => `<div class="row" style="min-height:48px;${a.k === "bills" ? "font-weight:800" : ""}">${swatch(a)}<div class="t"><b>${a.name}</b></div><div class="v">${fm(a.amt)}<small>${(a.amt / PAY * 100).toFixed(0)}%</small></div></div>`).join("")}
  <div class="row" style="min-height:48px"><span class="dot hatch"></span><div class="t"><b>Not assigned</b></div><div class="v" style="color:var(--warn)">$294<small>7%</small></div></div></div>`;
  return shell("budget", body, {});
}

/* ================= BUDGET concept C: money blocks ================= */
function squarify(items, x, y, w, h) {
  const out = []; const total = items.reduce((s, i) => s + i.v, 0); const scale = (w * h) / total;
  let rest = items.map(i => ({ ...i, a: i.v * scale }));
  const worst = (row, len) => { const s = row.reduce((t, r) => t + r.a, 0); const mx = Math.max(...row.map(r => r.a)), mn = Math.min(...row.map(r => r.a)); return Math.max((len * len * mx) / (s * s), (s * s) / (len * len * mn)); };
  while (rest.length) {
    const len = Math.min(w, h); let row = [rest[0]]; let i = 1;
    while (i < rest.length && worst([...row, rest[i]], len) <= worst(row, len)) { row.push(rest[i]); i++; }
    const s = row.reduce((t, r) => t + r.a, 0);
    if (w >= h) { const cw = s / h; let cy = y; row.forEach(r => { const rh = r.a / cw; out.push({ ...r, x, y: cy, w: cw, h: rh }); cy += rh; }); x += cw; w -= cw; }
    else { const rh = s / w; let cx = x; row.forEach(r => { const rw = r.a / rh; out.push({ ...r, x: cx, y, w: rw, h: rh }); cx += rw; }); y += rh; h -= rh; }
    rest = rest.slice(i);
  }
  return out;
}
function budgetC() {
  const W = 358, H = 470, items = [...ALLOC.map(a => ({ ...a, v: a.amt })), { k: "un", name: "Not assigned", v: UNASSIGNED, c: "var(--c-unassigned)", ic: "sparkle", who: "Spare" }];
  const blocks = squarify(items, 0, 0, W, H).map(b => { const small = b.w < 90 || b.h < 80;
    return `<div style="position:absolute;left:${b.x + 3}px;top:${b.y + 3}px;width:${b.w - 6}px;height:${b.h - 6}px;border-radius:16px;padding:${small ? 8 : 12}px;overflow:hidden;${b.k === "un" ? "border:2px dashed var(--c-unassigned);background:var(--surface)" : `background:color-mix(in srgb, ${b.c} 18%, var(--surface));box-shadow:inset 0 0 0 1.5px color-mix(in srgb, ${b.c} 40%, transparent)`}">
    <span style="color:${b.k === "un" ? "var(--warn)" : b.c}">${I(b.ic)}</span><div style="font-weight:700;font-size:${small ? 11.5 : 14}px;line-height:1.15;margin-top:4px">${b.name}</div><div style="font-weight:800;font-size:${small ? 14 : 22}px" class="num">${fm(b.v)}</div>${!small ? `<div class="muted" style="font-size:12px">${b.who} · ${(b.v / PAY * 100).toFixed(0)}%</div>` : ""}</div>`; }).join("");
  const body = `<div class="titlerow"><h1>Budget</h1><span class="pill-btn outline">${I("sliders")}Rebalance</span></div>
  <div style="display:flex;align-items:baseline;justify-content:space-between;margin:0 2px 10px"><div><span class="big" style="font-size:34px">$4,500</span><span class="muted" style="font-weight:650"> per fortnight</span></div><span class="chip warn">$294 spare</span></div>
  <div style="position:relative;width:${W}px;height:${H}px;margin:0 -3px">${blocks}</div>
  <p class="note" style="margin-top:10px">${I("info")}Each block’s size matches its share of pay. Tap a block to see or change it.</p>`;
  return shell("budget", body, {});
}

/* ================= EXPENSES ================= */
function expenses(o = {}) {
  const billRow = b => `<div class="row"><span class="ico" style="background:color-mix(in srgb, ${b.t === "Fixed" ? "var(--x-fixed)" : "var(--x-flex)"} 14%, transparent);color:${b.t === "Fixed" ? "var(--x-fixed)" : "var(--x-flex)"}">${I(b.ic)}</span><div class="t"><b>${b.n}</b><small>${fm(b.amt)} ${b.per}</small></div><div class="v">${fm(b.fn, true)}<small>per fortnight</small></div></div>`;
  const body = `
  <div class="titlerow"><div><h1>Expenses</h1><div class="sub">Regular costs your plan pays for</div></div></div>
  <section class="card" style="border-radius:var(--r-hero);padding:20px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="kicker">Planned expenses</div><div class="big" style="margin-top:6px;font-size:40px">$1,716<span style="font-size:24px">.46</span></div><div class="muted" style="font-size:13px;margin-top:4px">per fortnight, from Bills & spending ($1,842)</div></div></div>
    <div class="stack" style="margin-top:16px;height:22px" role="img" aria-label="Fixed bills $1,212.92, flexible $460, yearly bills $43.54, spare $125.54"><i style="flex:${EXP.fixed};background:var(--x-fixed)"></i><i style="flex:${EXP.flex};background:var(--x-flex)"></i><i style="flex:${EXP.year};background:var(--x-year)"></i><i style="flex:${EXP.spare}" class="hatch"></i></div>
    <div class="legend"><div><span class="dot" style="background:var(--x-fixed)"></span>Fixed bills<b>$1,212.92</b></div><div><span class="dot" style="background:var(--x-flex)"></span>Flexible<b>$460.00</b></div><div><span class="dot" style="background:var(--x-year)"></span>Yearly bills<b>$43.54</b></div><div><span class="dot hatch"></span>Spare<b>$125.54</b></div></div>
    <div style="margin-top:14px"><span class="chip good">${I("check")}All covered · $125.54 spare</span></div>
  </section>
  <div style="display:flex;gap:8px;margin:16px 0 0;overflow:hidden"><span class="chip brand" style="height:34px;padding:0 14px">All 9</span><span class="chip" style="height:34px;padding:0 14px;background:var(--surface)">Fixed 5</span><span class="chip" style="height:34px;padding:0 14px;background:var(--surface)">Flexible 2</span><span class="chip" style="height:34px;padding:0 14px;background:var(--surface)">Yearly 2</span></div>
  <h2>Yearly bills · saving up <small>$43.54/fn</small></h2>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    <div class="card" style="border-radius:var(--r-tile);padding:14px;background:var(--p-butter)"><div style="display:flex;justify-content:space-between">${ring(84, 52, 7, "var(--x-year)", `<span style="font-size:12px">84%</span>`, "var(--surface)")}<span class="chip good" style="height:24px;font-size:12px">${I("check")}On track</span></div><b style="display:block;margin-top:10px">Car insurance</b><div class="muted" style="font-size:12.5px">$860 of $1,020 · due Feb</div></div>
    <div class="card" style="border-radius:var(--r-tile);padding:14px;background:var(--bad-soft)"><div style="display:flex;justify-content:space-between">${ring(63, 52, 7, "var(--bad)", `<span style="font-size:12px">63%</span>`, "var(--surface)")}<span class="chip bad" style="height:24px;font-size:12px;background:var(--surface)">${I("alert")}$16 behind</span></div><b style="display:block;margin-top:10px">Car rego</b><div class="muted" style="font-size:12.5px">$70 of $112 · due Mar</div></div>
  </div>
  <h2>Fixed bills <small>$1,212.92/fn</small></h2>
  <div class="card" style="padding:4px 16px">${BILLS.filter(b => b.t === "Fixed").map(billRow).join("")}</div>
  <h2>Flexible costs <small>$460/fn</small></h2>
  <div class="card" style="padding:4px 16px">${BILLS.filter(b => b.t === "Flexible").map(billRow).join("")}</div>`;
  return shell("expenses", body, o);
}
function addExpense(step) {
  const cats = [["house", "Housing"], ["bolt", "Utilities"], ["cart", "Everyday"], ["umbrella", "Insurance"], ["tv", "Subscriptions"], ["car", "Car"], ["card", "Repayments"], ["heart", "Family & pets"]];
  if (step === 1) return sheet("Add expense", `<p class="muted" style="margin:-4px 0 14px;font-size:14px">What kind of cost is it?</p>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">${cats.map(([ic, l]) => `<button style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 4px;border-radius:var(--r-tile);background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line);font-size:12px;font-weight:650;text-align:center"><span class="ico">${I(ic)}</span>${l}</button>`).join("")}</div>
    <button class="btn ghost" style="margin-top:14px">${I("edit")}Something else</button>
    <p class="note" style="margin-top:14px">${I("info")}For regular costs like rent or power. Moni doesn’t log purchases.</p>`, { style: "padding-bottom:calc(var(--nav-h) + 92px)" });
  return sheet("Utilities", `
    <div style="display:flex;gap:8px;flex-wrap:wrap">${["Electricity", "Gas", "Water", "Internet", "Mobile phone"].map((n, i) => `<span class="chip ${i === 0 ? "brand" : ""}" style="height:36px;padding:0 14px;${i ? "background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line)" : ""}">${i === 0 ? I("check") : ""}${n}</span>`).join("")}</div>
    <div class="field"><label>Name</label><div class="input">Electricity</div></div>
    <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:10px"><div class="field"><label>Amount</label><div class="input focus"><span class="pre">$</span>180</div></div><div class="field"><label>How often</label><div class="seg" style="height:52px;align-items:center"><span>Wk</span><span>Fn</span><span class="on">Mth</span><span>Yr</span></div></div></div>
    <div class="field"><label>Kind of cost</label><div class="seg"><span class="on">Fixed bill</span><span>Flexible</span><span>Yearly</span></div></div>
    <div style="margin-top:14px;padding:12px 14px;border-radius:var(--r-inner);background:var(--brand-soft);font-size:14px"><b class="num">= $83.08 per fortnight</b><div class="muted" style="font-size:12.5px">Paid from Bills & spending · spare becomes $42.46</div></div>
    <button class="btn" style="margin-top:14px">Add expense</button>`, { back: true, style: "top:120px" });
}

/* ================= GOALS ================= */
function goalTile(g, o = {}) {
  const p = pct(g.saved, g.target), done = p >= 100;
  return `<div class="card" style="border-radius:var(--r-tile);padding:14px;background:${g.bg};box-shadow:none;${o.span ? `grid-column:${o.span};` : ""}${o.tall ? "grid-row:span 2;display:flex;flex-direction:column;" : ""}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start">${done ? `<span class="ico" style="background:var(--surface);color:var(--good)">${I("check")}</span>` : ring(p, o.tall ? 76 : 52, o.tall ? 9 : 7, g.c, `<span style="font-size:${o.tall ? 17 : 12.5}px">${p}%</span>`, "var(--surface)")}<span class="chip" style="height:22px;font-size:11.5px;background:var(--surface)">${g.who}</span></div>
    <div style="display:flex;align-items:center;gap:6px;margin-top:10px;font-weight:750"><span style="color:${g.c}">${I(g.ic)}</span>${g.n}</div>
    <div class="num" style="font-size:15px;font-weight:750;margin-top:2px">${fm(g.saved)} <span class="muted" style="font-weight:600">of ${fm(g.target)}</span></div>
    <div class="muted" style="font-size:12px;margin-top:2px">${done ? "Reached 🎉" : g.status}</div>
    ${o.bar ? `<div class="track" style="margin-top:10px;background:var(--surface)"><i style="width:${p}%;background:${g.c}"></i></div>` : ""}</div>`;
}
function featured(g) {
  const p = pct(g.saved, g.target), segs = 20;
  return `<section style="background:linear-gradient(145deg,#C2367A 0%,#9B4FD8 55%,#5A4BD1 100%);color:#fff;border-radius:var(--r-hero);padding:20px;position:relative;overflow:hidden">
    <div style="display:flex;justify-content:space-between;align-items:center"><span class="chip" style="background:rgba(255,255,255,.2);color:#fff">${I("star")}Featured · Joint</span><span style="font-size:13px;font-weight:700;opacity:.9">${I("cal")} ${g.deadline}</span></div>
    <div style="display:flex;align-items:center;gap:16px;margin-top:14px">
      <div style="flex:1"><div style="display:flex;align-items:center;gap:8px;font-size:18px;font-weight:800">${I(g.ic)}${g.n}</div><div class="big" style="color:#fff;font-size:52px;margin-top:6px">${p}%</div><div style="font-weight:700;margin-top:4px" class="num">${fm(g.saved)} <span style="opacity:.8;font-weight:600">of ${fm(g.target)} saved</span></div></div>
      <div style="display:grid;grid-template-columns:repeat(5,14px);gap:5px" role="img" aria-label="${p}% saved">${Array.from({ length: segs }, (_, i) => `<span style="width:14px;height:14px;border-radius:4px;background:${i < Math.round(p / 5) ? "#fff" : "rgba(255,255,255,.25)"}"></span>`).join("")}</div>
    </div>
    <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.25);display:flex;justify-content:space-between;font-size:13px;font-weight:650"><span>${I("check")} ${g.status}</span><span class="num">+$243 each fortnight</span></div>
  </section>`;
}
function goals(o = {}) {
  const body = `
  <div class="titlerow"><div><h1>Goals</h1><div class="sub"><b class="num" style="color:var(--ink)">$36,550</b> saved of $90,200 · 41%</div></div></div>
  ${featured(GOALS.japan)}
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
    ${goalTile(GOALS.ef, { span: "1/-1", bar: true })}
    ${goalTile(GOALS.house, { tall: true })}
    ${goalTile(GOALS.camera)}
    ${goalTile(GOALS.bike)}
    ${goalTile(GOALS.couch, { span: "1/-1" })}
  </div>
  <p class="note" style="margin-top:14px">${I("info")}“Saved” is what you’ve told Moni is already in savings. Each pay plans to add more.</p>`;
  return shell("goals", body, o);
}
function goalDetail() {
  const g = GOALS.japan;
  return sheet("Japan trip", `
    <div style="display:flex;align-items:center;gap:16px">${ring(43, 104, 12, "var(--c-goals)", `<div style="font-size:24px">43%</div>`)}<div><div class="big" style="font-size:32px">$3,400</div><div class="muted" style="font-weight:650">of $8,000 saved</div><div style="margin-top:6px"><span class="chip good">${I("check")}On track for Sep 2027</span></div></div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:16px">${[["Still to save", "$4,600"], ["Each fortnight", "$243"], ["Deadline", "Sep 2027"]].map(([k, v]) => `<div style="background:var(--surface-2);border-radius:var(--r-inner);padding:10px"><div class="faint" style="font-size:11.5px;font-weight:700">${k}</div><div style="font-weight:800" class="num">${v}</div></div>`).join("")}</div>
    <div class="kicker" style="margin-top:16px">Where the $243 comes from</div>
    <div class="row" style="min-height:44px"><span class="dot" style="background:var(--c-aroha);border-radius:50%"></span><div class="t"><b>Aroha</b><small>60% of Aroha’s joint goals money</small></div><div class="v">$129.60</div></div>
    <div class="row" style="min-height:44px"><span class="dot" style="background:var(--c-sam);border-radius:50%"></span><div class="t"><b>Sam</b><small>60% of Sam’s joint goals money</small></div><div class="v">$113.40</div></div>
    <div class="row" style="min-height:44px"><span class="ico" style="width:32px;height:32px">${I("bank")}</span><div class="t"><b>Kept in Joint savings</b><small>$18,150 balance, all earmarked for goals</small></div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px"><button class="btn ghost">${I("star")}Featured ✓</button><button class="btn">${I("edit")}Edit goal</button></div>`, { style: "top:150px" });
}
function goalsEmpty() {
  const body = `<div class="titlerow"><div><h1>Goals</h1><div class="sub">Save for the things that matter</div></div></div>
  <section class="card" style="border-radius:var(--r-hero);padding:28px 22px;text-align:center;margin-top:8px">
    <div style="position:relative;width:150px;height:150px;margin:0 auto">
      ${ring(0, 150, 14, "var(--c-goals)", "", "var(--p-rose)")}
      <div style="position:absolute;inset:34px;border-radius:50%;background:var(--p-lilac);display:grid;place-items:center;color:var(--c-invest)"><svg class="i" viewBox="0 0 24 24" style="width:44px;height:44px"><path d="${P.flag}"/></svg></div>
    </div>
    <h3 style="font-size:22px;margin:18px 0 6px;letter-spacing:-.015em">What are you saving for?</h3>
    <p class="muted" style="margin:0 0 18px">A holiday, a house deposit or a safety net. Set a target and Moni shows how each pay gets you there.</p>
    <button class="btn">${I("plus")}Create a goal</button>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px">${["Emergency fund", "Holiday", "House deposit", "New car"].map(n => `<span class="chip" style="height:34px">${n}</span>`).join("")}</div>
  </section>
  <p class="note" style="margin-top:14px;justify-content:center">${I("info")}Tip: start with an emergency fund of 3 months’ costs.</p>`;
  return shell("goals", body, { fab: "round", appbar: appbar("Our flat", "K") });
}

/* ================= WEALTH ================= */
function wealth(o = {}) {
  const row = (ic, n, sub, v, c, est) => `<div class="row"><span class="ico" style="background:color-mix(in srgb, ${c} 14%, transparent);color:${c}">${I(ic)}</span><div class="t"><b>${n}${est ? ` <span class="chip" style="height:20px;font-size:11px;padding:0 6px">Est.</span>` : ""}</b><small>${sub}</small></div><div class="v">${v}</div></div>`;
  const body = `
  <div class="seg" style="margin:4px 0 14px"><span class="on">Accounts</span><span>Investments</span><span>History</span></div>
  <section style="background:var(--hero);color:#fff;border-radius:var(--r-hero);padding:20px">
    <div style="font-size:13px;font-weight:700;color:var(--hero-ink-2)">NET WORTH</div><div class="big" style="color:#fff;margin-top:6px">$404,340</div>
    <div style="font-size:12.5px;color:var(--hero-ink-2);margin-top:4px">${I("info")} Includes $794,000 of estimates · reviewed 1 Dec</div>
    <div style="margin-top:16px;display:grid;gap:8px">
      <div><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>${I("plus")} You own</span><span class="num">$926,790</span></div><div style="height:12px;border-radius:6px;background:var(--hero-track);margin-top:5px"><i style="display:block;height:100%;width:100%;border-radius:6px;background:#fff"></i></div></div>
      <div><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>− You owe</span><span class="num">$522,450</span></div><div style="height:12px;border-radius:6px;background:var(--hero-track);margin-top:5px"><i style="display:block;height:100%;width:${(NW.owed / NW.assets * 100).toFixed(1)}%;border-radius:6px;background:repeating-linear-gradient(135deg,#fff 0 4px,rgba(255,255,255,.5) 4px 8px)"></i></div></div>
    </div>
  </section>
  <h2>What you own <small>$926,790</small></h2>
  <div class="card"><div class="stack" style="height:18px" role="img" aria-label="${NW_GROUPS.map(g => `${g.n} ${fm(g.v)}`).join(", ")}">${NW_GROUPS.map(g => `<i style="flex:${g.v};background:${g.c}"></i>`).join("")}</div>
    <div class="legend">${NW_GROUPS.map(g => `<div><span class="dot" style="background:${g.c}"></span>${g.n}<b>${fm(g.v)}</b></div>`).join("")}</div></div>
  <h2>Our home</h2>
  <section class="card" style="border-radius:var(--r-tile);background:var(--p-sky);box-shadow:none">
    <div style="display:flex;align-items:center;gap:12px"><span class="ico" style="background:var(--surface);color:var(--w-prop)">${I("house")}</span><div style="flex:1"><b>Our home <span class="chip" style="height:20px;font-size:11px;padding:0 6px;background:var(--surface)">Est.</span></b><div class="muted" style="font-size:12.5px">Valued Oct 2026 · linked to Home loan</div></div></div>
    <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:baseline"><span class="kicker">Your equity</span><span style="font-size:24px;font-weight:800" class="num">$267,600</span></div>
    <div class="stack" style="height:20px;margin-top:8px;background:var(--surface)"><i style="flex:267600;background:var(--w-prop)"></i><i style="flex:512400;background:repeating-linear-gradient(135deg,var(--w-debt) 0 4px,color-mix(in srgb,var(--w-debt) 40%,var(--surface)) 4px 8px)"></i></div>
    <div class="legend"><div><span class="dot" style="background:var(--w-prop)"></span>Equity 34%<b>$267,600</b></div><div><span class="dot" style="background:var(--w-debt)"></span>Loan 66%<b>$512,400</b></div></div>
    <div class="muted" style="font-size:12.5px;margin-top:8px">Value $780,000 − loan $512,400. Both still count once in net worth.</div>
  </section>
  <h2>Cash & savings <small>$48,890</small></h2>
  <div class="card" style="padding:4px 16px">
    ${row("wallet", "Everyday", "Shared", "$2,340", "var(--w-cash)")}
    ${row("piggy", "Joint savings", "Shared · all for goals", "$18,150", "var(--w-cash)")}
    ${row("piggy", "House deposit saver", "Shared · all for goals", "$18,400", "var(--w-cash)")}
    ${row("lock", "Term deposit", "Shared", "$10,000", "var(--w-cash)")}
  </div>
  <h2>You owe <small>$522,450</small></h2>
  <div class="card" style="padding:4px 16px">
    ${row("house", "Home loan", "Shared · Our home", `<span style="color:var(--bad)">$512,400</span>`, "var(--w-debt)")}
    ${row("card", "Credit card", "Shared", `<span style="color:var(--bad)">$1,150</span>`, "var(--w-debt)")}
    ${row("grad", "Student loan", "Sam", `<span style="color:var(--bad)">$8,900</span>`, "var(--w-debt)")}
  </div>`;
  return shell("wealth", body, o);
}
function addWealth() {
  const grp = (t, items) => `<div class="kicker" style="margin:14px 0 8px">${t}</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${items.map(([ic, l]) => `<button style="display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:12px;border-radius:var(--r-inner);background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line);font-size:12.5px;font-weight:650;text-align:left;min-height:82px"><span style="color:var(--brand)">${I(ic)}</span>${l}</button>`).join("")}</div>`;
  return sheet("Add asset or debt", `<div class="seg"><span class="on">${I("plus")} Something I own</span><span>− Something I owe</span></div>
    ${grp("Money", [["wallet", "Everyday"], ["piggy", "Savings"], ["lock", "Term deposit"]])}
    ${grp("Investments", [["trend", "Shares and ETFs"], ["chart", "Managed fund"], ["leaf", "KiwiSaver or super"]])}
    ${grp("Property", [["house", "Home"], ["building", "Investment property"]])}
    ${grp("Other", [["car", "Vehicle"], ["briefcase", "Business"], ["sparkle", "Other asset"]])}`, { style: "top:60px" });
}

/* ================= viewer + desktop ================= */
function budgetViewer() {
  const ab = appbar().replace('<span class="sp"></span>', '<span class="sp"></span><span class="chip">' + I("eye") + "View only</span>");
  return budget({ fab: "none", appbar: ab }).replace(`<span class="pill-btn outline">${I("sliders")}Rebalance</span>`, "").replace(`<span class="pill-btn" style="height:36px;background:var(--surface);color:var(--warn)">Assign</span>`, "");
}
function desktop() {
  return `<div class="desk"><nav class="rail" aria-label="Main"><div class="hh" style="margin:4px 8px 22px"><span class="hh-badge">${I("home")}</span>Aroha & Sam</div>${TABS.map(([k, l, ic]) => `<a class="${k === "budget" ? "on" : ""}">${I(ic)}${l}</a>`).join("")}
    <button class="fab" style="position:static;margin-top:20px;width:100%;justify-content:center">${I("plus")}New allocation</button></nav>
  <main><div class="titlerow"><div><h1>Budget</h1><div class="sub">Fortnight · Mon 7 Dec 2026</div></div><div style="display:flex;gap:10px"><div class="seg sm" style="width:280px"><span>Week</span><span class="on">Fortnight</span><span>Month</span></div><span class="pill-btn outline">${I("sliders")}Rebalance</span></div></div>
    ${budgetHero({ sel: "bills" })}
    <h2>Where it goes <small>8 allocations</small></h2>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${ALLOC.map((a, i) => allocCard(a, i === 0)).join("")}</div></main>
  <aside><div class="kicker">SELECTED</div><h3 style="font-size:22px;margin:4px 0 10px">Bills & spending</h3>${allocDetail().replace(/^.*?<div class="sheet-h">.*?<\/div>/s, "").replace(/<\/section>$/, "")}</aside></div>`;
}

/* ================= router ================= */
const SCREENS = {
  home: () => home(), "home-fab": () => home({ fab: "open", overlay: quickAdd() }),
  budget: () => budget(), "budget-selected": () => budget({ sel: "bills", fab: "none", overlay: allocDetail() }), "budget-viewer": budgetViewer,
  "budget-a": budgetA, "budget-c": budgetC,
  expenses: () => expenses(), "expenses-add-1": () => expenses({ fab: "open", overlay: addExpense(1) }), "expenses-add-2": () => expenses({ fab: "none", overlay: addExpense(2) }),
  goals: () => goals(), "goals-detail": () => goals({ fab: "none", overlay: goalDetail() }), "goals-empty": goalsEmpty,
  wealth: () => wealth(), "wealth-add": () => wealth({ fab: "none", overlay: addWealth() }),
  desktop,
};
P.users = circ(9, 8, 3.5) + "M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6";
document.getElementById("root").innerHTML = (SCREENS[S] || SCREENS.home)();
