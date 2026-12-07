/* Phase 14A.1 mockups: "less UI, more design". Same synthetic Aroha & Sam household as 14A
   (figures from js/model/calc.js for Mon 7 Dec 2026). Not app code, no real data. */
const q = new URLSearchParams(location.search);
const S = q.get("s") || "home";
document.documentElement.dataset.theme = q.get("t") === "dark" ? "dark" : "light";
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const P = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z", pie: "M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z",
  basket: "M4 9h16l-1.6 10.2a1 1 0 0 1-1 .8H6.6a1 1 0 0 1-1-.8zM9 9l3-5 3 5", target: circ(12, 12, 9) + circ(12, 12, 5) + circ(12, 12, 1.2),
  chart: "M5 20V11M11 20V5M17 20v-7M3 20h18", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6 6 18", down: "M7 10l5 5 5-5",
  bell: "M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0", chev: "M9 6l6 6-6 6", arrow: "M5 12h14M13 6l6 6-6 6",
  shield: "M12 3 4.5 6v6c0 4.4 3.2 7.8 7.5 9 4.3-1.2 7.5-4.6 7.5-9V6z", plane: "M2.5 12.5 21 4l-6.5 17-3-7.5z M11.5 13.5 21 4",
  house: "M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-5h4v5", sofa: "M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 17v2M18 17v2",
  camera: "M4 8h3l2-3h6l2 3h3v11H4z" + circ(12, 13, 3.4), bike: circ(6, 16, 3.5) + circ(18, 16, 3.5) + "M6 16l4-8h5l3 8M8 6h3M12 16l3.3-8",
  car: "M5 16v-4l2-5h10l2 5v4M3 16h18v3H3zM7.5 13.5h.01M16.5 13.5h.01", bolt: "M13 2 4.5 14h7l-1 8 8.5-12h-7z",
  wifi: "M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01", phone: "M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2",
  cart: "M3 4h2l2.5 11h11L21 7H6.2M9 20h.01M18 20h.01", fuel: "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 2v7a1.5 1.5 0 0 0 3 0V8l-3-3",
  tv: "M3 6h18v12H3zM8 21h8M9 3l3 3 3-3", umbrella: "M3 12a9 9 0 0 1 18 0zM12 12v6.5a2 2 0 0 0 4 0", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  more: "M5 12h.01M12 12h.01M19 12h.01", bank: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18", check: "M5 12.5l4.5 4.5L19 7",
};
const I = (n, st = "") => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="${st}"><path d="${P[n]}"/></svg>`;
const fm = (n, c = false) => "$" + n.toLocaleString("en-NZ", { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 });
const k = n => n >= 1000 ? "$" + (n / 1000).toLocaleString("en-NZ", { maximumFractionDigits: 1 }) + "k" : "$" + n;

/* ---------- shell ---------- */
const TABS = [["home", "Home", "home"], ["budget", "Budget", "pie"], ["expenses", "Expenses", "basket"], ["goals", "Goals", "target"], ["wealth", "Wealth", "chart"]];
const FAB_LABEL = { home: "Add something", budget: "Add allocation", expenses: "Add expense", goals: "Add goal", wealth: "Add asset or debt" };
const topBar = () => `<header class="top"><span class="hh">Aroha & Sam ${I("down", "width:16px;height:16px;color:var(--ink-3)")}</span><span class="sp"></span><button class="ib" aria-label="Reminders">${I("bell")}</button><span class="av" aria-label="Account">A</span></header>`;
const nav = t => `<nav class="nav" aria-label="Main">${TABS.map(([id, l, ic]) => `<a class="${id === t ? "on" : ""}"${id === t ? ' aria-current="page"' : ""}>${I(ic)}${l}</a>`).join("")}</nav>`;
const fab = (t, open) => `<button class="fab${open ? " open" : ""}" aria-label="${open ? "Close" : FAB_LABEL[t]}"${t === "home" ? ` aria-haspopup="menu" aria-expanded="${!!open}"` : ""}>${I("plus")}</button>`;
const page = (t, body, o = {}) => `<div class="screen">${topBar()}${body}</div>${nav(t)}${o.overlay || ""}${o.fab === false ? "" : fab(t, o.open)}`;
const ring = (p, size, sw, color, inner = "", track = "var(--track)") => { const r = (size - sw) / 2, C = 2 * Math.PI * r;
  return `<div class="ring" style="position:relative;width:${size}px;height:${size}px"><svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${sw}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(C * p) / 100} ${C}"/></svg><div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center">${inner}</div></div>`; };

/* ================= HOME ================= */
function home(o = {}) {
  const body = `
  <div style="text-align:center;margin-top:34px">
    <div class="label">Next payday · 3 days</div>
    <div style="display:flex;justify-content:center;margin-top:16px">${ring(93, 216, 12, "var(--brand)", `<div><div class="fig" style="font-size:48px">$2,400</div><div class="label" style="margin-top:8px;font-size:15px">Aroha · Thu 10 Dec</div></div>`, "color-mix(in srgb, var(--warn) 55%, transparent)")}</div>
    <div style="margin-top:14px;font-weight:600"><span class="n">$2,232</span> planned · <span class="n" style="color:var(--warn)">$168 unplanned</span></div>
  </div>
  <button class="btn" style="margin-top:28px">Plan payday</button>
  <div style="margin-top:40px">
    <div class="r"><span class="ini" style="background:var(--s2);width:28px;height:28px;font-size:12px">S</span><span class="nm">Sam</span><span class="label">Thu 17 Dec</span><span class="amt" style="width:64px;text-align:right">$2,100</span></div>
    <div class="r"><span style="width:28px;display:grid;place-items:center"><span style="width:8px;height:8px;border-radius:50%;background:var(--warn)"></span></span><span class="nm">Car rego is $16 behind</span>${I("chev", "color:var(--ink-3);width:18px;height:18px")}</div>
  </div>`;
  return page("home", body, o);
}
function homeMenu() {
  const it = (ic, l) => `<button role="menuitem">${I(ic)}${l}</button>`;
  return `<div class="scrim"></div><div class="menu" role="menu" aria-label="Add">${it("receipt", "Expense")}${it("target", "Goal")}${it("pie", "Allocation")}${it("bank", "Asset or debt")}</div>`;
}

/* ================= BUDGET ================= */
const A = [
  { k: "bills", g: "Joint", n: "Bills & spending", v: 1842, c: "var(--j1)" }, { k: "ef", g: "Joint", n: "Emergency fund", v: 294, c: "var(--j2)" },
  { k: "jg", g: "Joint", n: "Joint goals", v: 405, c: "var(--j3)" }, { k: "inv", g: "Joint", n: "Investments", v: 360, c: "var(--j4)" },
  { k: "as", g: "Aroha", n: "Spending", v: 504, c: "var(--a1)" }, { k: "ag", g: "Aroha", n: "Goals", v: 192, c: "var(--a2)" },
  { k: "ss", g: "Sam", n: "Spending", v: 462, c: "var(--s1)" }, { k: "sg", g: "Sam", n: "Goals", v: 147, c: "var(--s2)" },
];
const OPEN = 294, PAY = 4500;
function budget(o = {}) {
  const sel = o.sel;
  const bar = `<div class="bar" style="height:64px;border-radius:16px;margin-top:18px" role="img" aria-label="Pay $4,500 per fortnight. ${A.map(a => `${a.g} ${a.n} $${a.v}`).join(", ")}. Unplanned $294.">${A.map(a => `<i class="${sel && sel !== a.k ? "dim" : ""}" style="flex:${a.v};background:${a.c}"></i>`).join("")}<i class="open ${sel ? "dim" : ""}" style="flex:${OPEN}"></i></div>`;
  const span = (f, l, c) => `<div style="flex:${f};padding-top:8px;font-size:13px;font-weight:600;color:${c};white-space:nowrap;overflow:hidden">${l}</div>`;
  const axis = `<div style="display:flex">${span(2901, "Joint", "var(--j2)")}${span(696, "Aroha", "var(--a1)")}${span(609, "Sam", "var(--s1)")}${span(OPEN, "", "")}</div>`;
  const grp = (g, tot, color) => `<div class="group"><div class="gh"><span class="sq" style="background:${color}"></span>${g}<span class="t">${fm(tot)}</span></div>${A.filter(a => a.g === g).map(a => `<div class="r" style="${sel === a.k ? "background:var(--track);margin:0 -12px;padding:0 12px;border-radius:14px;border-color:transparent" : ""}"><span class="strip" style="background:${a.c}"></span><span class="nm">${a.n}</span><span class="amt">${fm(a.v)}</span></div>`).join("")}</div>`;
  const body = `
  <div class="title"><h1>Budget</h1><button class="link">Rebalance</button></div>
  <button class="link" style="color:var(--ink-2);min-height:32px;font-size:14px">Fortnight ${I("down", "width:16px;height:16px")}</button>
  <div style="margin-top:22px"><div class="label">Pay</div><div class="fig" style="font-size:48px;margin-top:6px">$4,500</div></div>
  ${bar}${axis}
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px"><span style="color:var(--warn);font-weight:600"><span class="n">$294</span> unplanned</span><button class="link">Assign</button></div>
  ${grp("Joint", 2901, "var(--j2)")}${grp("Aroha", 696, "var(--a1)")}${grp("Sam", 609, "var(--s1)")}
  <div class="group"><div class="r"><span class="nm">Payday plan</span>${I("chev", "color:var(--ink-3);width:18px;height:18px")}</div><div class="r" style="border-top:1px solid var(--line)"><span class="nm">Pay, fair split and money flow</span>${I("chev", "color:var(--ink-3);width:18px;height:18px")}</div></div>`;
  return page("budget", body, o);
}
function allocSheet() {
  return `<div class="scrim" style="background:transparent"></div><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t">
    <div class="grab"></div>
    <div style="display:flex;align-items:flex-start;justify-content:space-between"><div><div id="sh-t" style="font-size:20px;font-weight:650;letter-spacing:-.01em">Bills & spending</div><div class="label" style="margin-top:2px">Joint</div></div><span style="display:flex;gap:8px"><button class="x" aria-label="More: reorder, colour, delete">${I("more")}</button><button class="x" aria-label="Close">${I("x")}</button></span></div>
    <div style="display:flex;align-items:baseline;gap:10px;margin-top:20px"><span class="fig" style="font-size:46px">$1,842</span><span class="label">planned · 41% of pay</span></div>
    <div class="hr"></div>
    <div class="bar" style="height:10px;border-radius:5px" role="img" aria-label="Aroha $960, Sam $882"><i style="flex:960;background:var(--a1)"></i><i style="flex:882;background:var(--s1)"></i></div>
    <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:15px"><span><span class="label">Aroha</span> <b class="n">$960</b></span><span><span class="label">Sam</span> <b class="n">$882</b></span></div>
    <div class="hr"></div>
    <div style="display:flex;justify-content:space-between"><span class="label" style="font-size:15px">Covers expenses</span><b class="n">$1,716.46</b></div>
    <div style="display:flex;justify-content:space-between;margin-top:10px"><span class="label" style="font-size:15px">Spare</span><b class="n" style="color:var(--good)">$125.54</b></div>
    <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:10px;margin-top:26px"><button class="btn q">Edit</button><button class="btn">Change amount</button></div>
  </section>`;
}

/* ================= EXPENSES ================= */
function expenses(o = {}) {
  const row = (ic, n, amt, c, sub = "") => `<div class="r"><span class="nm">${n}${sub ? `<small>${sub}</small>` : ""}</span><span class="amt">${amt}</span></div>`;
  const gh = (n, c, t) => `<div class="gh" style="color:${c};font-size:14px"><span class="sq" style="background:${c}"></span>${n}<span class="t" style="color:var(--ink-3)">${t}</span></div>`;
  const body = `
  <div class="title"><h1>Expenses</h1></div>
  <div style="margin-top:22px"><div class="label">Each fortnight</div><div class="fig" style="font-size:48px;margin-top:6px">$1,716<span style="font-size:28px">.46</span></div></div>
  <div class="bar" style="height:8px;border-radius:4px;margin-top:18px;background:var(--track)" role="img" aria-label="$1,716.46 of $1,842 budget used, $125.54 spare"><i style="flex:1716.46;background:var(--ink);border-radius:4px"></i><i style="flex:125.54;box-shadow:none"></i></div>
  <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:14px"><span class="label">of $1,842</span><span style="color:var(--good);font-weight:600" class="n">$125.54 spare</span></div>
  <div style="margin-top:22px;padding:14px 16px;border-radius:18px;background:var(--warn-bg);display:flex;align-items:center;gap:12px"><span class="nm" style="flex:1;font-weight:600">Car rego <span style="color:var(--warn)">is $16 behind</span></span><button class="link" style="min-height:32px;color:var(--warn)">Fix</button></div>
  <div class="group">${gh("Bills", "var(--g-bills)", "$1,212.92")}
    ${row("house", "Rent", "$525<small> /wk</small>", "var(--g-bills)")}${row("bolt", "Power", "$180<small> /mo</small>", "var(--g-bills)")}${row("wifi", "Internet", "$85<small> /mo</small>", "var(--g-bills)")}${row("phone", "Phones", "$60<small> /mo</small>", "var(--g-bills)")}${row("tv", "Streaming", "$28<small> /mo</small>", "var(--g-bills)")}</div>
  <div class="group">${gh("Everyday", "var(--g-every)", "$460.00")}${row("cart", "Groceries", "$160<small> /wk</small>", "var(--g-every)")}${row("fuel", "Petrol", "$70<small> /wk</small>", "var(--g-every)")}</div>
  <div class="group">${gh("Yearly", "var(--g-year)", "$43.54")}${row("umbrella", "Car insurance", "$1,020<small> /yr</small>", "var(--g-year)", "February")}${row("car", "Car rego", "$112<small> /yr</small>", "var(--g-year)", "March")}</div>
  <div class="group"><div class="r"><span class="nm">About these costs</span>${I("chev", "color:var(--ink-3);width:18px;height:18px")}</div></div>`;
  return page("expenses", body, o);
}

/* ================= GOALS ================= */
const pair = () => `<span style="display:flex"><span class="ini" style="background:var(--a2);box-shadow:0 0 0 2px rgba(255,255,255,.6)">A</span><span class="ini" style="background:var(--s2);margin-left:-6px;box-shadow:0 0 0 2px rgba(255,255,255,.6)">S</span></span>`;
const one = (l, c) => `<span class="ini" style="background:${c}">${l}</span>`;
function tileBig(g) {
  return `<div style="background:${g.bg};border-radius:26px;padding:18px;min-height:${g.h}px;display:flex;flex-direction:column;color:${g.ink}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start">${I(g.ic, "width:28px;height:28px")}${g.who}</div><div style="flex:1"></div>
    <div class="fig" style="font-size:44px">${g.p}%</div><div style="font-weight:650;color:var(--ink);margin-top:8px">${g.n}</div><div class="n" style="font-size:13.5px;color:var(--ink-2);margin-top:2px">${g.s} of ${g.t}</div></div>`;
}
function tileRing(g) {
  return `<div style="background:${g.bg};border-radius:26px;padding:18px;min-height:${g.h}px;display:flex;flex-direction:column;color:${g.ink}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start">${ring(g.p, 64, 7, g.ink, I(g.ic, "width:24px;height:24px"), "color-mix(in srgb, currentColor 16%, transparent)")}${g.who}</div><div style="flex:1"></div>
    <div style="font-weight:650;color:var(--ink)">${g.n}</div><div class="n" style="font-size:13.5px;color:var(--ink-2);margin-top:2px"><b style="color:${g.ink}">${g.p}%</b> · ${g.s} of ${g.t}</div></div>`;
}
function goals(o = {}) {
  const body = `
  <div class="title"><h1>Goals</h1><span class="label n">$36,550 saved</span></div>
  <section style="margin-top:22px;background:var(--gf);border-radius:32px;padding:22px;height:270px;display:flex;flex-direction:column;color:var(--gf-ink);position:relative;overflow:hidden">
    <svg viewBox="0 0 24 24" aria-hidden="true" style="position:absolute;right:-26px;top:34px;width:190px;height:190px;stroke:currentColor;fill:none;stroke-width:.9;opacity:.16;stroke-linejoin:round"><path d="${P.plane}"/></svg>
    <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-weight:650;color:var(--ink);font-size:18px">Japan trip</span>${pair()}</div>
    <div style="flex:1"></div>
    <div class="fig" style="font-size:84px;letter-spacing:-.05em">43%</div>
    <div class="bar" style="height:12px;border-radius:6px;margin-top:16px;background:rgba(255,255,255,.55)" role="img" aria-label="$3,400 of $8,000 saved"><i style="flex:3400;background:var(--gf-ink);border-radius:6px"></i><i style="flex:4600;box-shadow:none"></i></div>
    <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:14px;color:var(--ink-2)" class="n"><span><b style="color:var(--ink)">$3,400</b> saved</span><span>$8,000</span></div>
  </section>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px;align-items:start">
    <div style="display:grid;gap:12px">${tileBig({ bg: "var(--g-ef)", ink: "var(--g-ef-ink)", ic: "shield", who: pair(), p: 64, n: "Emergency fund", s: "$9.6k", t: "$15k", h: 214 })}${tileRing({ bg: "var(--g-cam)", ink: "var(--g-cam-ink)", ic: "camera", who: one("A", "var(--a2)"), p: 36, n: "Camera", s: "$650", t: "$1.8k", h: 176 })}</div>
    <div style="display:grid;gap:12px">${tileRing({ bg: "var(--g-house)", ink: "var(--g-house-ink)", ic: "house", who: pair(), p: 31, n: "House deposit", s: "$18.4k", t: "$60k", h: 176 })}${tileBig({ bg: "var(--g-bike)", ink: "var(--g-bike-ink)", ic: "bike", who: one("S", "var(--s2)"), p: 70, n: "Bike", s: "$2.1k", t: "$3k", h: 214 })}</div>
  </div>
  <div style="margin-top:12px;background:var(--g-done);border-radius:22px;padding:0 18px;height:60px;display:flex;align-items:center;gap:12px">${I("sofa", "color:var(--ink-2)")}<span style="flex:1;font-weight:600">New couch</span><span class="label n">$2,400</span><span style="color:var(--good)">${I("check")}</span></div>`;
  return page("goals", body, o);
}

/* ================= WEALTH ================= */
function wealth(o = {}) {
  const G = [["Property", 780000, "var(--w-prop)"], ["KiwiSaver", 69700, "var(--w-ks)"], ["Cash & savings", 48890, "var(--w-cash)"], ["Investments", 14200, "var(--w-inv)"], ["Other", 14000, "var(--w-other)"]];
  const gh = (n, c, t) => `<div class="gh"><span class="sq" style="background:${c};border-radius:50%"></span>${n}<span class="t">${t}</span></div>`;
  const r = (n, v, sub = "", who = "", est = false) => `<div class="r"><span class="nm">${n}${est ? '<span class="tag">Est.</span>' : ""}${sub ? `<small>${sub}</small>` : ""}</span>${who}<span class="amt">${v}</span></div>`;
  const body = `
  <div style="display:flex;gap:22px;margin-top:6px;border-bottom:1px solid var(--line)">${["Accounts", "Investments", "History"].map((t, i) => `<span style="padding:10px 0 12px;font-weight:600;font-size:15px;${i ? "color:var(--ink-3)" : "box-shadow:inset 0 -2px 0 var(--ink)"}">${t}</span>`).join("")}</div>
  <div style="margin-top:26px"><div class="label">Net worth</div><div class="fig" style="font-size:52px;margin-top:6px">$404,340</div></div>
  <div style="margin-top:22px;display:grid;grid-template-columns:44px 1fr auto;gap:10px 12px;align-items:center;font-size:14px">
    <span class="label">Own</span><div class="bar" style="height:14px;border-radius:7px" role="img" aria-label="Own $926,790: ${G.map(g => `${g[0]} $${g[1].toLocaleString()}`).join(", ")}">${G.map(g => `<i style="flex:${g[1]};background:${g[2]}"></i>`).join("")}</div><b class="n">$926,790</b>
    <span class="label">Owe</span><div style="height:14px"><div class="bar" style="height:14px;border-radius:7px;width:${(522450 / 926790 * 100).toFixed(1)}%" role="img" aria-label="Owe $522,450"><i style="flex:1;background:var(--w-owe)"></i></div></div><b class="n">$522,450</b>
  </div>
  <div class="label" style="margin-top:14px;font-size:13px">Includes <span class="n">$794,000</span> estimated</div>
  <div class="group">${gh("Property", "var(--w-prop)", "$780,000")}
    <div class="r" style="flex-wrap:wrap;padding:12px 0"><span class="nm">Our home<span class="tag">Est.</span></span><span class="amt">$780,000</span>
      <div style="flex-basis:100%;margin-top:10px"><div class="bar" style="height:6px;border-radius:3px" role="img" aria-label="Equity $267,600, loan $512,400"><i style="flex:267600;background:var(--w-prop)"></i><i style="flex:512400;background:color-mix(in srgb, var(--w-owe) 45%, var(--track))"></i></div>
      <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:13px" class="n"><span><span class="label" style="font-size:13px">Equity</span> <b>$267,600</b></span><span class="label" style="font-size:13px">Loan $512,400</span></div></div></div></div>
  <div class="group">${gh("KiwiSaver", "var(--w-ks)", "$69,700")}${r("Aroha", "$38,500")}${r("Sam", "$31,200")}</div>
  <div class="group">${gh("Cash & savings", "var(--w-cash)", "$48,890")}${r("Everyday", "$2,340")}${r("Joint savings", "$18,150", "For goals")}${r("House deposit saver", "$18,400", "For goals")}${r("Term deposit", "$10,000")}</div>
  <div class="group">${gh("Investments", "var(--w-inv)", "$14,200")}${r("Shared ETFs", "$14,200")}</div>
  <div class="group">${gh("Other", "var(--w-other)", "$14,000")}${r("Car", "$14,000", "", "", true)}</div>
  <div class="group">${gh("You owe", "var(--w-owe)", "$522,450")}${r("Home loan", "$512,400", "Our home")}${r("Credit card", "$1,150")}${r("Student loan", "$8,900", "", one("S", "var(--s2)"))}</div>
  <div class="group"><div class="r"><span class="nm">Balances updated 1 Dec</span>${I("chev", "color:var(--ink-3);width:18px;height:18px")}</div></div>`;
  return page("wealth", body, o);
}

const SCREENS = {
  home: () => home(), "home-fab": () => home({ open: true, overlay: homeMenu() }),
  budget: () => budget(), "budget-selected": () => budget({ sel: "bills", fab: false, overlay: allocSheet() }),
  expenses: () => expenses(), goals: () => goals(), wealth: () => wealth(),
};
document.getElementById("root").innerHTML = (SCREENS[S] || SCREENS.home)();
