/* Net worth tab: real account balances, and whether goal money lines up with savings.

   Layout only. Every figure comes from compute() (model/calc.js) through fill(), exactly as before,
   and every edit goes through the same boxes (data-l="nw" …) and handlers, in the editing sheet
   (ui/budget-sheets.js). Balances are typed in by hand: nothing here talks to a bank, so the wording
   says "last reviewed", never "synced" or "live".

   Goal money: a goal's Saved amount is money that already sits in one of these accounts, so it's
   shown as a slice of that account's balance ("earmarked"), never added on top of it. */
import { miniDonut } from "../mini-donut.js";
import { app, readOnly } from "../ctx.js";
import { esc } from "../dom.js";
import { K, attrs } from "../inputs.js";
import { budgetUI } from "../budget-sheets.js";
import { isShared } from "../../model/schema.js";
import { nwStatus as nwStatusOf } from "../../model/calc.js"; // the status wording is the model's own, unchanged
import { money, MONTHS } from "../../model/format.js";
import { n, blank, parseDate, daysBetween } from "../../model/util.js";
import { itemIcon } from "../icons.js";
import { isObjectColour } from "../palette.js";
import { GROUPS as W_GROUPS, categoryOf, validKind, isProperty, equityOf, linkedProperty, valuationDue, amountProblem, sideOf } from "../../model/wealth.js";

/** The account types (exactly the stored ones), their fixed colours and short help. Never the accent. */
export const NW_TYPES = [
  { key: "Operating", label: "Everyday", col: "var(--nw-op)", help: "Everyday bills come out of it." },
  { key: "Savings", label: "Savings", col: "var(--nw-sav)", help: "Where goal money lives." },
  { key: "Investment", label: "Investments", col: "var(--nw-inv)", help: "Shares and funds. Feeds the Invest tab." },
  { key: "Super", label: "Super", col: "var(--nw-sup)", help: "Retirement savings, like KiwiSaver." },
  { key: "Property", label: "Property", col: "var(--nw-prop)", help: "A home or investment property, at its estimated value." },
  { key: "Asset", label: "Other asset", col: "var(--nw-other)", help: "Something else you own, like a car or a business." },
  { key: "Debt", label: "Debt", col: "var(--nw-debt)", help: "What you owe. Enter it as a positive number." },
];
/** How the list is grouped on screen (Phase 13C.3: model/wealth.js GROUPS). Only a heading: the type
    on each account is unchanged. tot: the figure key for the group's total; side: which Add flow the
    group's + button opens. */
const GROUP_UI = { cash: { tot: "nw.grp.cash", col: "var(--nw-sav)", side: "asset" }, long: { tot: "nw.grp.long", col: "var(--nw-sup)", side: "asset" },
  prop: { tot: "nw.grp.prop", col: "var(--nw-prop)", side: "asset" }, other: { tot: "nw.grp.other", col: "var(--nw-other)", side: "asset" },
  owed: { tot: "nw.grp.debt", col: "var(--nw-debt)", side: "liability" } };
const GROUPS = W_GROUPS.map(g => ({ ...g, ...GROUP_UI[g.key] }));
const ICON = {
  Operating: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="12" height="8.5" rx="1.8"/><path d="M2 7h12M4.5 10h2.5"/></svg>',
  Savings: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5a5 4 0 0 1 5-4h1.5a4.5 4 0 0 1 3.4 1.6l1.1-.4v2.6l-1 .4a4.5 4 0 0 1-1.5 1.8V13H10v-1h-3v1H5.5v-1.6A4 4 0 0 1 3 9.5z"/><path d="M7 3.5h2.5"/></svg>',
  Investment: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12l3.5-4 3 2.5 4.5-6"/><path d="M10.5 4.5h3v3"/></svg>',
  Super: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14V8"/><path d="M8 8c0-2.8 1.8-4.5 4.8-4.5 0 3-1.8 4.5-4.8 4.5zM8 9.5C8 7.4 6.6 6 4 6c0 2.3 1.4 3.5 4 3.5z"/></svg>',
  Debt: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3" width="11" height="10" rx="1.8"/><path d="M5.5 6.5h5M5.5 9.5h3"/></svg>',
  Other: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5"/></svg>',
};
const S16 = d => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const HOME = S16('<path d="M2.5 7.5L8 3l5.5 4.5"/><path d="M4 6.5v6.5h8V6.5"/><path d="M6.8 13V10h2.4v3"/>');
const KEYS = S16('<path d="M2.5 13.5V7l4-3 4 3v6.5z"/><path d="M10.5 9h3v4.5h-3"/><path d="M5.3 10.5h2.4"/>');
const CAR = S16('<path d="M3 10.5l1.2-3.6A1.5 1.5 0 0 1 5.6 6h4.8a1.5 1.5 0 0 1 1.4.9L13 10.5"/><rect x="2" y="10" width="12" height="2.8" rx="1"/><path d="M4.5 12.8v1M11.5 12.8v1"/>');
ICON.Property = HOME; ICON.Asset = ICON.Other;
/** Icons for the kinds (Phase 13C.3), from the approved mock-ups. */
const KIND_ICON = {
  term: S16('<rect x="3" y="7" width="10" height="6.5" rx="1.6"/><path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7"/>'),
  fund: S16('<path d="M8 2.5v5.5h5.5A5.5 5.5 0 1 1 8 2.5z"/><path d="M10 1.8a5 5 0 0 1 4.2 4.2H10z"/>'),
  home: HOME, rental: KEYS, vehicle: CAR,
  business: S16('<rect x="2.5" y="5" width="11" height="8" rx="1.6"/><path d="M6 5V3.8A.8.8 0 0 1 6.8 3h2.4a.8.8 0 0 1 .8.8V5M2.5 8.5h11"/>'),
  mortgage: S16('<path d="M2.5 7.5L8 3l5.5 4.5"/><path d="M4 6.5v6.5h8V6.5"/><path d="M6.5 10h3"/>'), rentalMortgage: KEYS,
  student: S16('<path d="M1.5 6.5L8 3.5l6.5 3-6.5 3z"/><path d="M4 8v3c1.2 1 2.6 1.5 4 1.5s2.8-.5 4-1.5V8"/>'),
  personal: ICON.Debt,
  card: S16('<rect x="2" y="4" width="12" height="8.5" rx="1.8"/><path d="M2 7h12"/><path d="M10 10h2"/>'),
  vehicleFinance: CAR,
  bnpl: S16('<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>'),
};
export const nwIcon = t => ICON[t] || ICON.Other;
/** An account's own default icon: its kind's, else its type's. */
export const nwIconOf = a => (validKind(a.type, a.kind) && KIND_ICON[a.kind]) || nwIcon(a.type);
export const nwType = t => NW_TYPES.find(x => x.key === t) || { key: t || "", label: t || "No type", col: "var(--faint)", help: "" };
/** The short label for an account's category: its kind's ("Term deposit", "Mortgage"), else its type's
    as before ("Savings", "Investments", "Debt"), so older accounts read exactly as they did. */
export function nwLabel(a) {
  const c = categoryOf(a);
  return c && c.kind ? (c.short || c.label) : nwType(a.type).label;
}
const monthYear = s => { const d = parseDate(s); return d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : ""; };
const EST = '<span class="nw-tag" title="Estimated value">Est.</span>';
const CHEV = '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** Savings accounts with a name are the only ones goals are checked against (as before). */
const tracksGoals = a => a.type === "Savings" && !a.kind && !blank(a.name); // (a term deposit is savings, but goal money doesn't live there)

function row(a, ui, i, L) {
  const t = nwType(a.type), em = (app.C && app.C.earmark[a.id]) || 0, showBar = tracksGoals(a) && em > 0 && !ui.reorder;
  const over = em > n(a.balance), shared = isShared(app.state);
  const owner = shared && app.state.people.find(p => p.id === a.owner);
  const rowId = encodeURIComponent(a.id);
  return `<li class="ex">
    <button class="ex-row" type="button" data-edit-nw="${esc(a.id)}"${ui.reorder ? " disabled" : ""} aria-label="${esc(a.name || "Unnamed account")}: ${readOnly() ? "view" : "edit"}" aria-describedby="nw-detail-${rowId} nw-value-${rowId}">
      <span class="ex-ic${a.icon && itemIcon(a.icon) ? " has-icon" : ""}" style="--cat:${isObjectColour(a.colour) ? `var(--o-${a.colour})` : t.col}" aria-hidden="true">${itemIcon(a.icon) || nwIconOf(a)}</span>
      <span class="ex-main"><span class="ex-name">${esc(a.name || "Unnamed account")}${a.est === true && !blank(a.balance) && !ui.reorder ? EST : ""}</span>
        <span class="ex-sub" id="nw-detail-${rowId}">${ui.reorder ? esc(nwLabel(a)) : `${shared ? `<span class="nw-owner">${esc(owner?.name || (a.owner ? "Owner unavailable" : "Shared"))}</span>` : ""}${K(`nw.${a.id}.sub`)}`}${ui.reorder ? "" : ` ${K(`nw.${a.id}.flag`, "chip")}`}</span>
        ${showBar ? `<span class="ex-prog nw-em${over ? " over" : ""}" aria-hidden="true"><span data-k="nw.${esc(a.id)}.bar"></span></span>` : ""}</span>
      <span class="ex-amt${a.type === "Debt" ? " owed" : ""}" id="nw-value-${rowId}">${K(`nw.${a.id}.v`)}<small>${K(`nw.${a.id}.ow`)}</small></span>${ui.reorder ? "" : CHEV}</button>
    ${!ui.reorder && isProperty(a) ? equityBox(a) : ""}
    ${ui.reorder ? `<span class="mv-row"><button class="mv-btn" type="button" data-move="up" data-l="nw" data-i="${esc(a.id)}" aria-label="Move ${esc(a.name || "this")} up"${i === 0 ? " disabled" : ""}>↑</button><button class="mv-btn" type="button" data-move="down" data-l="nw" data-i="${esc(a.id)}" aria-label="Move ${esc(a.name || "this")} down"${i === L.length - 1 ? " disabled" : ""}>↓</button></span>` : ""}
  </li>`;
}

/** Under a property: its value, the mortgages linked to it, and the equity left (value − linked
    mortgages). Derived for display only: equity is never added to a total. */
function equityBox(a) {
  // from the budget being drawn (not the last calculation, which may still be another household's)
  const e = equityOf(app.state.nw.accounts)[a.id];
  if (!e || !e.mortgages.length) return "";
  const k = x => `nw.${a.id}.eq.${x}`;
  return `<div class="nw-eq" aria-label="Equity in ${esc(a.name || "this property")}" role="group">
    <span class="nw-eq-bar" aria-hidden="true"><span data-k="${esc(k("bar"))}"></span></span>
    <p><span>Value</span><span>${K(k("v"))}</span></p>
    <p><span>${K(k("ml"))}</span><span>${K(k("o"))}</span></p>
    <p class="t"><span>Equity</span><span>${K(k("e"))}</span></p>
    ${K(k("note"), "nw-eq-note")}</div>`;
}

export function view() {
  const S = app.state, L = S.nw.accounts, ro = readOnly(), ui = budgetUI();
  const savings = L.filter(tracksGoals);

  const open = id => document.getElementById(id)?.open ? " open" : "";
  // Phase 14 (14A.1): net worth as one figure, then what you own against what you owe as two bars
  // (drawn in draw(); own is split by group colour). Estimates and anything not counted are said plainly.
  const hero = `<section class="nw-hero mx-hero" aria-live="polite">
    <p class="mx-label">${K("nw.kick")}</p>
    <div class="nw-head" id="nwHead"><span class="amt ind-amount mx-fig">${K("nw.net")}</span></div>
    <div class="nw-oo" id="nwOO"${L.length ? "" : " hidden"}>
      <span class="mx-label">Own</span><span class="nw-oo-bar" id="nwOwn" role="img"></span><b class="n">${K("nw.assets")}</b>
      <span class="mx-label">Owe</span><span class="nw-oo-track"><span class="nw-oo-bar owe" id="nwOwe" role="img"></span></span><b class="n">${K("nw.debt")}</b>
    </div>
    <p class="nw-ad sr-only"><span>Assets <b>${K("nw.assets")}</b></span><span>Owed <b>${K("nw.debt")}</b></span></p>
    <p data-k="nw.est" data-base="nw-est"></p>
    <p data-k="nw.inc" data-base="nw-inc" role="status"></p>
    <p class="ind-sub nw-manual sr-only">Manually entered balances</p>
  </section>`;

  const breakdown = L.length ? `<details class="ind-card ind-detail nw-breakdown mx-more" id="nwBreakdown"${open("nwBreakdown")}><summary>Assets and goal earmarks</summary>
    <div class="nw-mix" id="nwMix"><span class="nw-donut" id="nwBar"></span><ul class="nw-key" id="nwKey"></ul></div>
    ${savings.length ? `<div class="nw-gm">
      <h3>Goal money in savings</h3>
      <div class="sp-figs"><div><small>In savings</small><b>${K("nw.gm.sav")}</b></div><div><small>For goals</small><b>${K("nw.gm.em")}</b></div><div><small>Not earmarked</small><b>${K("nw.gm.free")}</b></div></div>
      <p class="ind-sub">Earmarked money is already included in savings.</p>
    </div>` : ""}</details>` : "";

  const review = L.length ? `<details class="ind-card ind-detail nw-review mx-more" id="nwReview"${open("nwReview")}>
    <summary><span>Review balances</span><small>${K("nw.rev.when")}</small></summary>
    ${K("nw.rev", "chip")}
    ${ro ? "" : `<div class="nw-rv-act"><button class="ind-primary" type="button" id="revToday">Reviewed today</button>
      <details class="more nw-rv-date"${document.querySelector(".nw-rv-date")?.open ? " open" : ""}><summary>Pick a date</summary><input type="date" class="bs-in" id="rev" ${attrs("root", "", "nw.reviewed", "date")} value="${esc(S.nw.reviewed || "")}" aria-label="Last reviewed"></details></div>`}
  </details>` : "";

  let list;
  if (!L.length) list = `<section class="ind-card sp-empty"><h2>Start with an account</h2>
    <p class="ind-sub">Enter your balances to see your net worth.</p>${ro ? "" : `<button class="ind-primary" type="button" data-nw-new>+ Add an account</button>`}</section>`;
  else if (ui.reorder) list = `<section class="sp-list">
    <div class="b-row sec"><h2>Accounts</h2><button class="btn small ghost" type="button" data-reorder aria-pressed="true">Done</button></div>
    <p class="dim small-note">Move accounts up or down. The order is kept within each group.</p>
    <ul class="card ex-list reordering">${L.map((a, i) => row(a, ui, i, L)).join("")}</ul></section>`;
  else {
    const known = GROUPS.flatMap(g => g.types), other = L.filter(a => !known.includes(a.type));
    const groups = [...GROUPS, ...(other.length ? [{ key: "unknown", title: "Not counted", types: null }] : [])];
    list = `<section class="sp-list">
      <div class="b-row sec"><h2 class="sr-only">Accounts</h2></div>
      ${groups.map(g => {
        const items = g.types ? L.filter(a => g.types.includes(a.type)) : other; if (!items.length) return "";
        const col = g.col || "var(--faint)";
        return `<div class="ex-group" style="--cat:${col}"><div class="ex-gh"><span class="nw-dot" aria-hidden="true"></span><h3>${esc(g.title)}</h3>
          <span class="ex-gt">${g.tot ? K(g.tot) : ""}</span></div>
          <ul class="ex-list">${items.map(a => row(a, ui, L.indexOf(a), L)).join("")}</ul></div>`;
      }).join("")}
      ${ro ? "" : `<button class="ind-link" type="button" data-reorder aria-pressed="false">Reorder accounts</button>`}
    </section>`;
  }

  const help = `<details class="help"><summary>How it works</summary><ul>
    <li>Everyday (operating) accounts are where daily bills come out, so they aren’t checked against goals.</li>
    <li>Savings accounts hold goal money. “For goals” adds up the Saved amounts of goals tagged to the account on the Goals tab; “Not earmarked” is what’s left over. It’s the same money, not extra.</li>
    <li>Investment balances feed the starting balance on the Invest tab.</li>
    <li>Enter debts as positive numbers; they’re subtracted from your assets.</li>
    <li>Property and other things you own are counted at the value you enter. Mark a value as an estimate if it’s your best guess, and add when it was valued.</li>
    <li>A mortgage linked to a property shows that property’s equity (its value minus the mortgage). Each is still counted once: the property as an asset, the mortgage as what you owe.</li>
    <li>An account with no balance yet isn’t counted, and isn’t treated as $0. The total says so until you add it.</li>
    <li>Update balances roughly monthly and press “Reviewed today”.</li>
  </ul></details>`;
  return `<div class="nw-page mx-page"><div class="nw-side">${hero}<p class="nw-over" data-k="nw.gm.over" data-base="nw-over" role="status"></p></div><div class="nw-main">${list}${review}${breakdown}${help}</div></div>`;
}

function reviewedWhen(s, today) {
  const d = parseDate(s); if (!d) return "Not reviewed yet";
  const k = daysBetween(d, today), ago = k === 0 ? "today" : k === 1 ? "yesterday" : k > 1 ? `${k} days ago` : "";
  const sd = `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === today.getFullYear() ? "" : " " + d.getFullYear()}`;
  return `Last reviewed ${sd}${ago ? ` · ${ago}` : ""}`;
}

export function fill(D, C) {
  D["nw.net"] = money(C.nw.net); D["nw.net.sub"] = `Assets ${money(C.nw.assets, true)} minus liabilities ${money(C.nw.debt, true)}`;
  D["nw.cash"] = money(C.nw.cash); D["nw.inv"] = money(C.nw.inv); D["nw.supdebt"] = `${money(C.nw.sup, true)} / ${money(C.nw.debt, true)}`;
  D["nw.rev"] = C.reviewDue ? { t: "Review due", c: "warn" } : { t: "Recently reviewed", c: "ok" };
  const S = app.state;
  S.nw.accounts.forEach(a => {
    const em = C.earmark[a.id], named = !blank(a.name), noEm = ["Operating", "Super", "Debt", "Investment"].includes(a.type);
    D[`nw.${a.id}.em`] = !named || noEm ? "" : money(em);
    D[`nw.${a.id}.buf`] = !named ? "" : a.type === "Savings" ? money(n(a.balance) - em) : a.type === "Debt" ? "" : money(n(a.balance));
    D[`nw.${a.id}.st`] = nwStatusOf(a, em, C);
  });

  // new: the hero, group totals, goal money, and each account's row
  D["nw.assets"] = money(C.nw.assets); D["nw.debt"] = money(C.nw.debt);
  D["nw.grp.cash"] = money(C.nw.cash); D["nw.grp.long"] = money(C.nw.inv + C.nw.sup); D["nw.grp.debt"] = money(C.nw.debt);
  D["nw.grp.prop"] = money(C.nw.prop); D["nw.grp.other"] = money(C.nw.other);
  // Phase 13C.3: never present an incomplete total as complete, and say what's estimated
  const nb = C.nw.blank.length, nu = C.nw.uncounted.length;
  D["nw.kick"] = C.nw.complete ? "Net worth" : "Net worth so far";
  D["nw.est"] = { t: C.nw.est > 0.004 ? `Includes ${money(C.nw.est, true)} of estimated values` : "", c: C.nw.est > 0.004 ? "on" : "" };
  D["nw.inc"] = { t: [nb ? `${nb === 1 ? "1 item has" : `${nb} items have`} no value yet, so ${nb === 1 ? "it isn’t" : "they aren’t"} counted.` : "",
    nu ? `${nu === 1 ? "1 item has a type" : `${nu} items have types`} this version of the app doesn’t recognise, so ${nu === 1 ? "it isn’t" : "they aren’t"} counted.` : ""].filter(Boolean).join(" "), c: C.nw.complete ? "" : "on" };
  D["nw.rev.when"] = reviewedWhen(S.nw.reviewed, C.today);
  const sav = S.nw.accounts.filter(tracksGoals);
  const emT = sav.reduce((s, a) => s + C.earmark[a.id], 0);
  const free = sav.reduce((s, a) => s + Math.max(n(a.balance) - C.earmark[a.id], 0), 0);
  const overL = sav.filter(a => C.earmark[a.id] > n(a.balance) && n(a.balance) > 0);
  D["nw.gm.sav"] = money(C.nw.sav); D["nw.gm.em"] = money(emT); D["nw.gm.free"] = money(free);
  D["nw.gm.over"] = { t: overL.map(a => `${a.name} has ${money(C.earmark[a.id] - n(a.balance), true)} more promised to goals than is in it.`).join(" "), c: overL.length ? "on" : "" };
  S.nw.accounts.forEach(a => {
    const em = C.earmark[a.id], st = D[`nw.${a.id}.st`], t = nwType(a.type);
    D[`nw.${a.id}.v`] = blank(a.balance) ? "—" : money(n(a.balance));
    D[`nw.${a.id}.ow`] = a.type === "Debt" && !blank(a.balance) ? "owed" : "";
    const lab = nwLabel(a), prop = linkedProperty(S.nw.accounts, a), when = a.est === true ? monthYear(a.valued) : "";
    D[`nw.${a.id}.sub`] = sideOf(a.type) === "unknown" ? "Not counted: this version of the app doesn’t recognise its type"
      : blank(a.name) ? "Add a name to count it in goals"
      : blank(a.balance) ? `${lab} · add ${a.type === "Property" || a.type === "Asset" ? "a value" : "a balance"}`
      : a.type === "Savings" && !a.kind ? (em > 0 ? `Savings · ${money(em, true)} for goals` : "Savings · no goals linked")
      : [lab, prop ? prop.name || "Unnamed property" : "", when ? `valued ${when}` : ""].filter(Boolean).join(" · ");
    // Only the statuses that ask for attention (or confirm savings line up) show as a chip on the row;
    // an estimate over a year old gets a quiet "Update value"
    D[`nw.${a.id}.flag`] = valuationDue(a, C.today) ? { t: "Update value", c: "warn" } : st && ["ok", "warn", "bad"].includes(st.c) && a.type !== "Debt" && !(a.type === "Savings" && a.kind && st.c !== "bad") ? st : { t: "", c: "" };
    D[`nw.${a.id}.prob`] = amountProblem(a.balance, a.type);
    const e = C.nw.equity[a.id];
    if (e) {
      const k = x => `nw.${a.id}.eq.${x}`, nm = e.mortgages.length;
      D[k("v")] = e.value === null ? "—" : money(e.value); D[k("o")] = nm ? "−" + money(e.owed) : money(0);
      D[k("ml")] = nm === 1 ? "Mortgage" : `Mortgages (${nm})`;
      D[k("e")] = e.equity === null ? "—" : money(e.equity);
      D[k("bar")] = { w: e.value > 0 && e.equity !== null ? Math.max(0, Math.min(1, e.equity / e.value)) : 0 };
      D[k("note")] = { t: e.value === null ? "Add a value to see the equity." : e.missing.length ? `${e.missing.length === 1 ? "1 mortgage has" : `${e.missing.length} mortgages have`} no amount yet, so the equity may be lower.` : "", c: e.value === null || e.missing.length ? "on" : "" };
    }
    if (tracksGoals(a)) D[`nw.${a.id}.bar`] = { w: n(a.balance) > 0 ? Math.min(1, em / n(a.balance)) : em > 0 ? 1 : 0 };
  });
}

export function draw(C) {
  document.querySelector("#nwHead")?.classList.toggle("neg", C.nw.net < -0.004);
  // Phase 14: own vs owe. Own is split by group (the same groups and colours as the list); owe is drawn to scale.
  const own = document.querySelector("#nwOwn"), owe = document.querySelector("#nwOwe");
  if (own && owe) {
    const parts = [["Cash and savings", C.nw.cash, GROUP_UI.cash.col], ["Investments and KiwiSaver", C.nw.inv + C.nw.sup, GROUP_UI.long.col], ["Property", C.nw.prop, GROUP_UI.prop.col], ["Other", C.nw.other, GROUP_UI.other.col]].filter(p => p[1] > 0.004);
    const A = parts.reduce((t, p) => t + p[1], 0), D = Math.max(0, C.nw.debt), top = Math.max(A, D);
    own.innerHTML = parts.map(p => `<i style="flex:${p[1]};background:${p[2]}"></i>`).join("");
    own.style.width = top > 0 ? (A / top) * 100 + "%" : "0"; own.setAttribute("aria-label", `Own ${money(A)}${parts.length ? ": " + parts.map(p => `${p[0]} ${money(p[1])}`).join(", ") : ""}`);
    owe.style.width = top > 0 ? (D / top) * 100 + "%" : "0"; owe.setAttribute("aria-label", `Owe ${money(D)}`);
  }
  const el = document.querySelector("#nwBar"); if (!el) return;
  // Phase 9C.1: what you own, by kind, as a small doughnut. Only assets: what's owed is never a slice.
  const parts = NW_TYPES.filter(t => t.key !== "Debt").map(t => ({ name: t.label, label: t.label, v: { Operating: C.nw.op, Savings: C.nw.sav, Investment: C.nw.inv, Super: C.nw.sup, Property: C.nw.prop, Asset: C.nw.other }[t.key], col: t.col }))
    .filter((p, i) => i < 4 || p.v > 0.004); // Property and Other asset join only when there's something in them
  const shown = parts.filter(p => p.v > 0.004), chart = miniDonut(parts, "What you own", { size: 72 });
  el.innerHTML = chart;
  document.querySelector("#nwMix").hidden = !shown.length;
  document.querySelector("#nwKey").innerHTML = shown.map(p => `<li><i style="background:${p.col}" aria-hidden="true"></i><span>${p.name}</span><b>${money(p.v)}</b></li>`).join("");
}
