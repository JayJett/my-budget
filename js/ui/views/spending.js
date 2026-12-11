/* Spending tab: the spending budget (pool) from the Budget tab, what's planned against it, and the
   expenses themselves, including yearly "sinking" bills.

   Layout only. Every figure comes from compute() (model/calc.js) through fill(), exactly as before,
   and every edit goes through the same boxes (data-l="sp" …) and handlers, in the editing sheet
   (ui/budget-sheets.js). These are planned costs, not money already spent, so the wording says
   "planned", "budget" and "remaining", never "spent". */
import { app, readOnly } from "../ctx.js";
import { esc } from "../dom.js";
import { K } from "../inputs.js";
import { WORDS, VIEWS } from "../../model/periods.js";
import { money, m0, pct, monthYear } from "../../model/format.js";
import { n, blank } from "../../model/util.js";
import { drawSplit } from "../charts.js";
import { spendLabel } from "./labels.js";
import { budgetUI } from "../budget-sheets.js";
import { itemIcon } from "../icons.js";
import { isObjectColour } from "../palette.js";
import { essentialsHTML, refreshEssentials } from "../insight-view.js";

/** The three expense types, with their (fixed) colours and small icons. Colours never follow the accent. */
export const SP_TYPES = [
  { key: "Fixed", col: "var(--cat-fixed)", help: "The same every time, like rent." },
  { key: "Flexible", col: "var(--cat-flex)", help: "Varies, and is where you have choice, like groceries." },
  { key: "Sinking", col: "var(--cat-sink)", help: "A bill that lands now and then, like car rego, saved for a little at a time." },
];
const ICON = {
  Fixed: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="11" height="10" rx="2"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/></svg>',
  Flexible: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h10l-1 8.5H4z"/><path d="M6 5V4a2 2 0 0 1 4 0v1"/></svg>',
  Sinking: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h8v6a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 12.5z"/><path d="M5 6.5V5h6v1.5M6.5 9.5h3"/></svg>',
  Other: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5"/></svg>',
};
export const typeIcon = t => ICON[t] || ICON.Other;
const typeInfo = t => SP_TYPES.find(x => x.key === t) || { key: t || "Other", col: "var(--faint)" };
const PERIOD_WORD = { Week: "weekly", Fortnight: "fortnightly", Month: "monthly", Year: "yearly" };
const FREQ_SHORT = { Week: "/wk", Fortnight: "/fn", Month: "/mo", Year: "/yr" };
const isYearlySinking = s => s.type === "Sinking" && s.period === "Year";

function row(s, ui, i, L) {
  const t = typeInfo(s.type);
  return `<li class="ex">
    <button class="ex-row" type="button" data-edit-sp="${esc(s.id)}"${ui.reorder ? " disabled" : ""} aria-label="${esc(s.name || "Unnamed")}: edit" aria-describedby="expense-detail-${encodeURIComponent(s.id)} expense-value-${encodeURIComponent(s.id)}">
      <span class="ex-ic" style="--cat:${isObjectColour(s.colour) ? `var(--o-${s.colour})` : t.col}" aria-hidden="true">${itemIcon(s.icon) || typeIcon(t.key)}</span>
      <span class="ex-main"><span class="ex-name">${esc(s.name || "Unnamed")}</span>
        <span class="ex-sub" id="expense-detail-${encodeURIComponent(s.id)}">${ui.reorder ? esc(t.key) : `${K(`sp.${s.id}.note`)}<span class="sr-only">${K(`sp.${s.id}.cadence`)}</span>`}${isYearlySinking(s) && !ui.reorder ? ` ${K(`sp.${s.id}.sk`, "chip")}` : ""}</span>
        ${isYearlySinking(s) && !ui.reorder ? `<span class="ex-prog" aria-hidden="true"><span data-k="sp.${esc(s.id)}.bar"></span></span>` : ""}</span>
      <span class="ex-amt" id="expense-value-${encodeURIComponent(s.id)}">${K(`sp.${s.id}.as`)}<small>${K(`sp.${s.id}.f`)}</small><span class="sr-only">, ${K(`sp.${s.id}.v`)}<small>${K(`sp.${s.id}.per`)}</small></span></span>${ui.reorder ? "" : '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</button>
    ${ui.reorder ? `<span class="mv-row"><button class="mv-btn" type="button" data-move="up" data-l="sp" data-i="${esc(s.id)}" aria-label="Move ${esc(s.name || "this")} up"${i === 0 ? " disabled" : ""}>↑</button><button class="mv-btn" type="button" data-move="down" data-l="sp" data-i="${esc(s.id)}" aria-label="Move ${esc(s.name || "this")} down"${i === L.length - 1 ? " disabled" : ""}>↓</button></span>` : ""}
  </li>`;
}

export function view() {
  const S = app.state, L = S.spend, w = WORDS[S.viewAs], ro = readOnly(), ui = budgetUI();
  const seg = `<div class="viewas seg-wrap"><div class="seg" role="group" aria-label="Show amounts per">${VIEWS.map(k => `<button type="button" data-viewas="${k}" aria-pressed="${k === S.viewAs}">${WORDS[k].noun[0].toUpperCase() + WORDS[k].noun.slice(1)}</button>`).join("")}</div></div>`;

  // Phase 14 (14A.1): the recurring total, one thin bar against the money set aside for it, and only the
  // warnings that need doing. Same figures as before (compute()).
  const summary = `<section class="sp-sum mx-hero" aria-live="polite">
    <p class="mx-label">Planned expenses, each ${esc(w.noun)}</p><p class="ind-amount mx-fig">${K("sp.com")}</p>
    <div class="sp-cov" id="spCov" role="img"><span></span></div>
    <div class="sp-covline"><span class="ind-sp-funding">of <b>${K("sp.pool")}</b> set aside</span><span class="sp-head" id="spHead"><span class="amt">${K("sp.head")}</span> <span class="lab">${K("sp.head.lab")}</span></span></div>
    <p class="sp-nopool" data-k="sp.nopool" data-base="sp-nopool"></p>${K("sp.incomplete", "ind-sp-incomplete")}
    <div class="sp-alerts" id="spAlerts"></div></section>`;
  const breakdown = `<details class="ind-detail sp-detail mx-more"><summary>About these costs</summary>
    ${essentialsHTML(S, app.C)}
    <div class="sp-bar-wrap"><div class="split sp-bar" id="poolsplit" role="img" aria-label="Spending budget breakdown"></div></div>
    <div class="split-key" id="poolkey"></div>
    <p class="sp-funding-source">${esc(spendLabel(S))}</p><p>Budget: ${K("sp.pool.y")}. Planned: ${K("sp.com.y")}. Used: ${K("sp.used")}.</p>
    <p>${K("sp.buf.s")}: ${K("sp.buf")} ${esc(w.per)}. ${K("sp.sinkhelp")}.</p></details>`;

  let list;
  if (!L.length) list = `<section class="card sp-empty"><div class="sp-empty-ic" aria-hidden="true">${typeIcon("Flexible")}</div><h2>No expenses yet</h2>
    <p class="dim">Add what this budget pays for: rent, groceries, the yearly car rego.</p>${ro ? "" : `<div class="sp-empty-acts"><button class="btn primary" type="button" data-xp-open>Choose from common expenses</button></div>`}</section>`;
  else if (ui.reorder) list = `<section class="sp-list">
    <div class="b-row sec"><h2>Regular expenses</h2><button class="btn small ghost" type="button" data-reorder aria-pressed="true">Done</button></div>
    <p class="dim small-note">Move expenses up or down. The order is kept within each type.</p>
    <ul class="card ex-list reordering">${L.map((s, i) => row(s, ui, i, L)).join("")}</ul></section>`;
  else {
    const known = SP_TYPES.map(t => t.key), groups = [...SP_TYPES.map(t => t.key), ...new Set(L.map(s => s.type).filter(t => !known.includes(t)))];
    list = `<section class="sp-list">
      <div class="b-row sec"><h2 class="sr-only">Regular expenses</h2></div>
      ${groups.map(g => {
        const items = L.filter(s => (s.type || "") === g); if (!items.length) return "";
        const t = typeInfo(g);
        return `<div class="ex-group" style="--cat:${t.col}"><div class="ex-gh mx-gh"><span class="b-sq" style="background:${t.col}"></span><h3>${esc(g || "Other")}</h3><span class="mx-t">${K(`sp.grp.${g}`)}</span></div>
          <ul class="ex-list">${items.map(s => row(s, ui, L.indexOf(s), L)).join("")}</ul></div>`;
      }).join("")}
      ${ro ? "" : `<p class="sp-more"><button class="ind-link" type="button" data-xp-open>Choose suggested expenses</button><button class="ind-link" type="button" data-reorder aria-pressed="false">Reorder</button></p>`}
    </section>`;
  }
  return `<div class="ind-finance sp-page mx-page"><div class="ind-page-head mx-head"><h1 class="mx-title">Expenses</h1></div>${seg}<div class="ind-fin-summary">${summary}</div><div class="ind-fin-list">${list}${breakdown}${app.session?.user && !app.offline && !app.session.offline ? '<button type="button" class="btn small ghost" id="asbPrivate">Bank transactions</button>' : ""}</div></div>`;
}

/** "over", "under", "even" (matches to the cent shown) or "nopool". */
function spState(C) {
  const buf = C.v(C.spBuffer);
  return !(C.pool.spending > 0.004) ? "nopool" : Math.abs(buf) < 0.005 ? "even" : buf < 0 ? "over" : "under";
}

export function fill(D, C) {
  const v = C.v, w = WORDS[C.view];
  const incomplete = C.sp.filter(s => s.annual !== null && blank(s.amount)).length;
  D["sp.incomplete"] = incomplete ? `${incomplete} ${incomplete === 1 ? "expense needs" : "expenses need"} an amount` : "";
  D["sp.pool"] = money(v(C.pool.spending)); D["sp.pool.y"] = `From the budget, ${m0(C.pool.spending)} a year`;
  D["sp.com"] = money(v(C.committed)); D["sp.com.y"] = `Across categories, ${m0(C.committed)} a year`;
  D["sp.buf"] = money(v(C.spBuffer)); D["sp.buf.s"] = C.spBuffer >= 0 ? "Not yet assigned to an expense" : "Over budget"; // (Phase 9B: a plan, not spare cash)
  C.sp.forEach(s => {
    const todo = s.annual !== null && blank(s.amount); // Phase 9C.1: named, amount still to come (not $0)
    D[`sp.${s.id}.v`] = s.annual === null || todo ? "" : money(v(s.annual));
    D[`sp.${s.id}.p`] = s.annual === null || !C.pool.spending ? "" : pct(s.annual / C.pool.spending, 1);
    if (s.type === "Sinking" && s.period === "Year") {
      const k = s.sink;
      D[`sp.${s.id}.sk`] = !k ? (blank(s.due) && n(s.amount) > 0 ? { t: "Pick a due month", c: "warn" } : { t: "", c: "" }) : k.st;
      D[`sp.${s.id}.sk2`] = !k ? "" : `Due ${monthYear(k.next)}, ${k.periodsAway} ${k.periodsAway === 1 ? w.noun : w.plural} away${k.need ? `. Needs ${money(k.need)}${w.short}` : ""}`;
      // new: the thin progress bar on the row (set aside ÷ the bill), and the "Due Oct 2026" line
      D[`sp.${s.id}.bar`] = { w: k && k.A > 0 ? Math.min(1, n(s.aside) / k.A) : 0 };
    }
    // new: for the editing sheet
    D[`sp.${s.id}.pb`] = s.annual === null || !C.pool.spending ? "" : ` · ${pct(s.annual / C.pool.spending, 1)} of budget`;
    D[`sp.${s.id}.about`] = s.annual === null ? (blank(s.name) ? "Add a name to count this expense." : "") : `About ${money(v(s.annual))} ${w.per}`;
    if (s.type === "Sinking" && s.period === "Year") D[`sp.${s.id}.saved`] = `${money(n(s.aside))} set aside of ${money(n(s.amount))}`;
    // new: the small line under each expense, and "/fn" next to its amount
    D[`sp.${s.id}.per`] = s.annual === null || todo ? "" : w.short;
    D[`sp.${s.id}.sub`] = s.annual === null ? "Add a name to count it" : todo ? "Needs an amount"
      : s.type === "Sinking" && s.period === "Year" ? (s.sink ? `${money(n(s.amount))} · due ${monthYear(s.sink.next)}` : `${money(n(s.amount))} a year`)
      : s.period && s.period.toLowerCase() !== C.view ? `${money(n(s.amount))} ${PERIOD_WORD[s.period] || ""}`.trim()
      : (s.notes || "").trim().slice(0, 60);
    D[`sp.${s.id}.cadence`] = s.annual === null || todo || isYearlySinking(s) || s.period?.toLowerCase() !== C.view
      ? D[`sp.${s.id}.sub`] : "";
    // Phase 14: each expense as it's billed ("$525 /wk", "$1,020 /yr"); the per-period figure is kept for screen readers
    D[`sp.${s.id}.as`] = s.annual === null || todo ? "" : money(n(s.amount));
    D[`sp.${s.id}.f`] = s.annual === null || todo ? "" : ` ${FREQ_SHORT[s.period] || ""}`;
    D[`sp.${s.id}.note`] = s.annual === null ? "Add a name to count it" : todo ? "Needs an amount"
      : isYearlySinking(s) && s.sink ? `Due ${monthYear(s.sink.next)}` : "";
  });
  D["sp.tot"] = money(v(C.committed)); D["sp.totp"] = C.pool.spending ? pct(C.committed / C.pool.spending, 1) : "";
  const fx = C.spType("Fixed"), fl = C.spType("Flexible"), sk = C.spType("Sinking");
  D["sp.fixed"] = money(v(fx)); D["sp.flex"] = money(v(fl)); D["sp.sink"] = money(v(sk));
  // Phase 14: each group's total, per the chosen period
  new Set(C.sp.map(s => s.type)).forEach(t => { D[`sp.grp.${t}`] = money(v(C.spType(t))); });
  D["sp.sinkhelp"] = `Builds to ${m0(sk)} across the year for bills that land once`;

  // new: the headline. Compared at the cents shown, so rounding never shows "−$0.00 over".
  const buf = v(C.spBuffer), noPool = !(C.pool.spending > 0.004);
  const state = spState(C);
  D["sp.head"] = state === "over" ? money(-buf) : state === "under" ? money(buf) : state === "even" ? "On budget" : money(v(C.committed));
  D["sp.head.lab"] = { over: "over budget", under: "not yet assigned", even: "✓ matches the budget", nopool: "planned" }[state];
  refreshEssentials();
  D["sp.used"] = D["sp.totp"] || "—";
  D["sp.nopool"] = { t: noPool ? "There’s no spending budget yet. Give this budget’s spending account a share of pay on the Budget tab." : "", c: noPool ? "on" : "" };
}

/* Phase 14: one thin bar, planned against the money set aside; over budget fills it and marks where the budget ends. */
function drawCover(C) {
  const el = document.getElementById("spCov"); if (!el) return;
  const pool = C.pool.spending, com = C.committed, over = com > pool + 0.004 && pool > 0.004;
  const fill = el.firstElementChild; if (!fill) return;
  fill.style.width = (pool > 0.004 ? Math.min(1, com / pool) * 100 : com > 0 ? 100 : 0) + "%";
  el.classList.toggle("over", over); el.classList.toggle("none", !(pool > 0.004));
  el.setAttribute("aria-label", pool > 0.004 ? `${money(C.v(com))} planned of ${money(C.v(pool))} set aside${over ? `, ${money(C.v(com - pool))} over` : ""}` : `${money(C.v(com))} planned, nothing set aside yet`);
  // Yearly bills that are behind: one short line each, with a way to fix it (the expense's own sheet)
  const al = document.getElementById("spAlerts");
  if (al) al.innerHTML = C.sp.filter(s => s.sink && s.sink.st && s.sink.st.c === "bad" && !blank(s.name)).slice(0, 3).map(s =>
    `<button type="button" class="sp-alert" data-edit-sp="${esc(s.id)}"><span>${esc(s.name)} <b>is ${esc(String(s.sink.st.t).replace(/^./, c => c.toLowerCase()))}</b></span><span class="sp-fix">${readOnly() ? "View" : "Fix"}</span></button>`).join("");
}

export function draw(C) {
  const bank = document.getElementById("asbPrivate");
  if (bank) bank.onclick = () => showBank(bank);
  const v = C.v, $ = s => document.querySelector(s);
  drawCover(C);
  const pp = $("#poolsplit"); if (!pp) return;
  const parts = [...SP_TYPES.map(t => ({ name: t.key, v: v(C.spType(t.key)), col: t.col })), { name: "Remaining", v: Math.max(v(C.spBuffer), 0), col: "var(--unalloc)" }];
  const total = Math.max(v(C.pool.spending), v(C.committed));
  // Over budget: the bar is the whole plan, with a line where the budget ends.
  const state = spState(C), over = state === "over";
  const head = $("#spHead"); if (head) head.className = "sp-head " + state;
  drawSplit(pp, parts, total, over ? [v(C.pool.spending) / total] : []);
  pp.classList.toggle("over", over);
  const words = parts.filter(p => p.v > 0).map(p => `${p.name} ${money(p.v)}`);
  pp.setAttribute("aria-label", (`${words.join(", ")}${over ? `. Over budget by ${money(v(-C.spBuffer))}` : ""}`) || "Nothing planned yet");
  $("#poolkey").innerHTML = parts.filter(p => p.v > 0 || p.name !== "Remaining").map(p => `<span><i style="background:${p.col}"></i>${p.name} ${money(p.v)}</span>`).join("")
    + (over ? `<span class="over-tag">▲ Over by ${money(v(-C.spBuffer))}</span>` : "");
}

/* Keep bank data in this dialog only. Never put it in household state or exports. */
async function showBank(button) {
  const user = app.session?.user?.id;
  if (!user || app.offline || app.session.offline) return;
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Private ASB transactions");
  dialog.style.cssText = "width:min(94vw,32rem);max-height:85dvh;overflow:auto;padding:1.25rem";
  dialog.innerHTML = `<div class="b-row"><h2>ASB transactions</h2><button type="button" class="btn small">Close</button></div>
    <p>Private · Last 30 days · Settled only</p><div role="status">Checking Akahu…</div>`;
  document.body.append(dialog);
  const body = dialog.querySelector('[role="status"]');
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.querySelector("button").onclick = close;
  const auth = app.sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || session?.user?.id !== user) close();
  });
  const check = new MutationObserver(() => {
    if (!button.isConnected || app.session?.user?.id !== user) close();
  });
  check.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("pagehide", close);
  dialog.onclose = () => {
    auth.data.subscription.unsubscribe();
    check.disconnect();
    window.removeEventListener("pagehide", close);
    dialog.remove();
  };
  dialog.showModal();
  try {
    const { data, error } = await app.sb.functions.invoke("private-asb", { body: {} });
    if (!dialog.open || user !== app.session?.user?.id) return close();
    if (error) throw error;
    if (data.setup) {
      body.textContent = "Finish personal Akahu setup in Supabase. Your Moni Money user ID is " + user;
      body.style.overflowWrap = "anywhere";
      return;
    }
    if (data.empty) {
      body.textContent = "No active NZD accounts found. Check your ASB connection in My Akahu.";
      return;
    }
    const rows = data.rows;
    if (!rows.length) { body.textContent = "No settled transactions in this period."; return; }
    const dollars = cents => (cents / 100).toLocaleString("en-NZ", { style: "currency", currency: "NZD" });
    const categories = [...new Set(rows.map(t => t.category))].sort();
    body.innerHTML = `<input type="search" aria-label="Search transactions" placeholder="Search merchant or account" style="width:100%;padding:.7rem">
      <select aria-label="Category" style="width:100%;padding:.7rem;margin:.6rem 0"><option value="">All categories</option></select>
      <p></p><div></div>`;
    const search = body.querySelector("input"), select = body.querySelector("select");
    for (const name of categories) select.add(new Option(name, name));
    function renderBank() {
      const filtered = rows.filter(t => (!select.value || select.value === t.category) &&
        (t.label + " " + t.account).toLowerCase().includes(search.value.trim().toLowerCase()));
      const out = filtered.reduce((sum,t) => t.amount < 0 && t.category !== "Transfer" ? sum - t.amount : sum, 0);
      body.querySelector("p").textContent = filtered.length + " results · " + dollars(out) + " out excluding transfers";
      body.lastElementChild.innerHTML = filtered.map(t => {
        const date = new Date(t.date).toLocaleDateString("en-NZ", { timeZone: "Pacific/Auckland", day: "numeric", month: "short" });
        return `<div style="padding:.8rem 0;border-top:1px solid #8884;overflow-wrap:anywhere">
          <strong style="float:right;margin-left:.5rem">${dollars(t.amount)}</strong>${esc(t.label)}
          <br><small>${date} · ${esc(t.account)} · ${esc(t.category)}</small></div>`;
      }).join("");
    }
    search.oninput = select.onchange = renderBank;
    renderBank();
  } catch (error) {
    if (!dialog.open || user !== app.session?.user?.id) return close();
    if (error.context?.status === 403) {
      dialog.querySelector("h2").textContent = "Set up your own bank access";
      dialog.querySelector("p").textContent = "Bank connections are private to each login, even in a shared household.";
      body.innerHTML = `<p>You’ll need your own Akahu connection. Linking additional users to Moni Money isn’t available yet. Your budget still works without a bank connection.</p>
        <a href="https://my.akahu.nz/" target="_blank" rel="noopener noreferrer">Visit My Akahu</a>`;
      return;
    }
    body.textContent =
      "Couldn’t load transactions. Check your sign-in and Akahu connection, then reopen this panel.";
  }
}
