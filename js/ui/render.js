import { transactions, enabled, layout, redraw } from "./workspace.js";
/* Drawing the page. render() rebuilds the current tab; refresh() only updates the calculated
   numbers (so typing in a box never loses focus). */
import { updateFab } from "./fab.js";
import { app, readOnly, WEALTH } from "./ctx.js";
import { $, $$, esc } from "./dom.js";
import { pc } from "./inputs.js";
import { avatarHTML, myName } from "./profile.js";
import { compute } from "../model/calc.js";
import { WORDS, VIEWS } from "../model/periods.js";
import { listNames } from "../model/format.js";
import { accountColours } from "./charts.js";
import { TABS, SHORT, NAV, WEALTH_TABS } from "./views/labels.js";
import * as home from "./views/home.js";
import * as budget from "./views/budget.js";
import * as networth from "./views/networth.js";
import * as spending from "./views/spending.js";
import * as goals from "./views/goals.js";
import * as invest from "./views/invest.js";
import * as progress from "./views/progress.js";
import { hhAvatarHTML } from "./household-look.js";
import { householdMenuOpen } from "./household-menu.js";

const VIEWS_BY_TAB = { plan:transactions, transactions, home, budget, networth, spending, goals, invest, progress };

const ICONS = {
  home: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.3 7.4 8 2.8l5.7 4.6"/><path d="M3.8 6.4v7.1h8.4V6.4"/><path d="M6.6 13.5v-3.4h2.8v3.4"/></svg>',
  wealth: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 14h12M3.5 14V8.5M6.5 14V6M9.5 14V7.5M12.5 14V3.5"/></svg>',
  budget: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="6.2"/><path d="M8 1.8V8h6.2"/></svg>',
  networth: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 14h12M3.5 14V8M6.5 14V5M9.5 14V7M12.5 14V3"/></svg>',
  spending: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2.5 6h11l-1.2 7.5H3.7z"/><path d="M5.5 6l2.5-4 2.5 4"/></svg>',
  goals: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="6.2"/><circle cx="8" cy="8" r="3.4"/><circle cx="8" cy="8" r=".9" fill="currentColor"/></svg>',
  invest: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12l4-4 3 2.5L14 4"/><path d="M10.5 4H14v3.5"/></svg>',
  progress: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.5V8l2.4 1.6"/></svg>',
};

/** Which in-memory list a data-l key points at. "gp:<id>" is one person's goals. */
export function list(l) {
  const S = app.state;
  if (l.startsWith("gp:")) return S.goals.personal[l.slice(3)] || (S.goals.personal[l.slice(3)] = []);
  return { acc: S.accounts, nw: S.nw.accounts, sp: S.spend, gj: S.goals.joint, ef: [S.goals.ef], pp: S.people }[l];
}

export function applyUI() {
  const t = app.ui.theme;
  if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  document.body.classList.toggle("compact", app.ui.density === "compact");
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
    const dark = t === "dark" || (t === "auto" && meta.media.includes("dark"));
    meta.content = dark ? "#101626" : "#F2F4FB";
  });
}

const initial = p => (p.name || "?").trim().charAt(0).toUpperCase() || "?";

/** Header (Phase 7D.1): YOUR avatar on the left (it opens the account menu), the household's name, and,
    for more than one person, everyone's names underneath. The avatar uses your name and, when you're one
    of the people in the budget, your colour there (otherwise your accent). Nothing is fixed to particular people. */
export function renderBrand() {
  const P = app.state.people, names = P.map(p => (p.name || "").trim()).filter(Boolean);
  const title = app.household ? app.household.name : (names.length ? listNames(names) : "Moni Money");
  const btn = $("#menuBtn"), slot = $("#meSlot");
  if (slot && app.session) {
    slot.innerHTML = avatarHTML();
    const nm = myName();
    if (btn) btn.setAttribute("aria-label", nm ? `Open account menu (${nm})` : "Open account menu");
  }
  const brand = $("#brandNames");
  // Phase 9A: the household's picture and name are a button of their own: they open the household menu
  // (switch, settings, create). Your avatar on the left still opens your own menu.
  // Phase 13A: no "Moni Money" above the household's name (you know which app you're in)
  const tx = `<span class="brand-tx"><span class="brand-t">${esc(title)}</span>${P.length > 1 && names.length ? `<small>${esc(listNames(names))}</small>` : ""}</span>`;
  if (brand) brand.innerHTML = app.household
    ? `<button class="hh-trigger" id="hhBtn" type="button" aria-haspopup="menu" aria-expanded="${householdMenuOpen()}" aria-label="${esc(title)}: switch or manage households">${hhAvatarHTML(app.household, "sm")}${tx}<svg class="hh-caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6.5 8 10l3.5-3.5"/></svg></button>`
    : tx;
  document.title = `${title} · Budget`;
}

const viewAsBar = () => {
  const v = app.state.viewAs;
  return `<div class="viewas"><span>Show amounts per</span><div class="seg" role="group" aria-label="Show amounts per">${VIEWS.map(k => `<button type="button" data-viewas="${k}" aria-pressed="${k === v}">${WORDS[k].noun[0].toUpperCase() + WORDS[k].noun.slice(1)}</button>`).join("")}</div><small>Applies to everyone in the household.</small></div>`;
};

/** Wealth's three sections, as a segmented switch at the top of each (Phase 9A). */
// Phase 13A: no big page titles (the tab bar says where you are); kept for screen readers
const wealthNav = () => `<h2 class="sr-only">Wealth</h2><nav class="wl-nav" aria-label="Wealth"><div class="seg wl-seg" role="tablist" aria-label="Wealth views">${WEALTH_TABS.map(([k, l]) => `<button type="button" role="tab" class="wl-t" id="wealth-tab-${k}" data-tab="${k}" aria-selected="${k === app.tab}" aria-controls="wealthPanel" tabindex="${k === app.tab ? 0 : -1}"><span>${esc(l)}</span><span class="mark" data-mark="${k}"></span></button>`).join("")}</div></nav>`;

const welcomeBox = () => `<div class="welcome"><h3>Start your budget</h3><p>Nothing’s saved yet. Add your pay below, let the setup guide build a starting plan, or bring in a file you saved earlier.</p><button class="btn primary" type="button" data-act="setup">Use the setup guide</button> <button class="btn soft" type="button" data-act="import">Import a saved file</button></div>`;

const wideNav = matchMedia("(min-width: 64rem)");
const orientTabs = () => $("#tabs").setAttribute("aria-orientation",wideNav.matches?"vertical":"horizontal");
wideNav.addEventListener("change",orientTabs);
export function render() {
  orientTabs();
  if (!VIEWS_BY_TAB[app.tab]) app.tab = "budget";
  applyUI();
  if (app.setup) { renderBrand(); app.setup.render(); updateFab(); if (app.afterRender) app.afterRender(); return; } // the setup guide has the page to itself
  app.C = compute(app.state, app.today);
  app.colours = accountColours(app.state);
  // Phase 9A: five places. Wealth is lit for any of its three sections.
  const modern = enabled();
  const sections = modern ? NAV.map(([k,v])=> k==="spending"?["transactions","Transactions"]:k==="budget"?["plan","Budget"]:[k,v]) : NAV;
  const navOn = k => (modern && k==="plan" && ["budget","spending"].includes(app.tab)) || k === app.tab || (k === "wealth" && WEALTH.includes(app.tab));
  $("#tabs").innerHTML = sections.map(([k, l]) => `<button class="tab" role="tab" type="button" data-tab="${k}" aria-selected="${navOn(k)}"><span class="ti" aria-hidden="true">${ICONS[k==="plan"?"budget":k] || ICONS.spending}</span><span class="tl">${esc(l)}</span><span class="ts">${esc(SHORT[k] || (k==="plan"?"Budget":"Activity"))}</span><span class="mark" data-mark="${k}" aria-hidden="true"></span></button>`).join("");
  const note = !app.canWrite && app.household ? `<div class="welcome ro-note"><h3>You’re viewing ${esc(app.household.name)}</h3><p>You can look around, but changes are switched off. An owner can make you an editor in Household settings.</p></div>` : "";
  // (Budget and Spending have their own period switch, in their top card.)
  $("#app").innerHTML = note + (app.loaded && !app.hasData && app.canWrite && app.tab === "budget" ? welcomeBox() : "") + (WEALTH.includes(app.tab) ? `<div class="ind-wealth">${wealthNav()}<div id="wealthPanel" role="tabpanel" aria-labelledby="wealth-tab-${app.tab}">${VIEWS_BY_TAB[app.tab].view()}</div></div>` : VIEWS_BY_TAB[app.tab].view());
  if (modern) $("#app").innerHTML = layout($("#app").innerHTML);
  if (app.beforeRefresh) app.beforeRefresh(); // e.g. an open editing sheet redraws itself from the new state
  refresh();
  const ro = readOnly();
  document.body.classList.toggle("readonly", ro);
  if (ro) $$("#app [data-f], #app [data-add], #app [data-del], #app [data-addperson], #app [data-rmperson], #app [data-colour], #app [data-viewas]").forEach(el => el.disabled = true);
  updateFab(); // Phase 14B: the + button follows the tab, your role and reorder mode
  if (app.afterRender) app.afterRender(); // guided tours (ui/tour.js): keep a running tour in step, maybe offer one
}

export function refresh() {
  const C = app.C = compute(app.state, app.today), D = {};
  app.colours = accountColours(app.state);
  const mod = VIEWS_BY_TAB[app.tab];
  mod.fill(D, C);
  $$("[data-k]").forEach(el => {
    const v = D[el.dataset.k]; if (v === undefined) return;
    if (typeof v === "object") {
      if ("bg" in v) { el.style.background = v.bg; return; }
      if ("oc" in v) { el.style.setProperty("--oc", v.oc); return; }
      if ("w" in v) { el.style.width = (v.w * 100) + "%"; return; }
      if ("pw" in v) { el.style.width = `calc((100% - 20px) * ${Math.max(0, Math.min(1, v.pw))})`; return; }
      el.textContent = v.t; el.className = (el.dataset.base || "") + " " + (v.c || "");
    } else el.textContent = v;
  });
  if (mod.draw) mod.draw(C);
  redraw();
  renderBrand();
  // tab markers and the attention box
  // attention markers: each screen's own, and Wealth's adds up its three sections
  const marks = { ...C.issues, wealth: WEALTH.flatMap(k => C.issues[k] || []) };
  [...TABS(app.state).map(t => t[0]), "wealth"].forEach(k => { const L = marks[k] || [], c = L.length; document.querySelectorAll(`[data-mark="${k}"]`).forEach(m => { m.textContent = c || ""; m.parentElement.dataset.tip = c ? L.join(" ") : ""; }); });
  const at = $("#attn"), li = C.issues[app.tab] || [];
  if (at) { at.hidden = !li.length; at.innerHTML = li.length ? `<h3>${li.length === 1 ? "One thing" : li.length + " things"} to look at</h3><ul>${li.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""; }
}

app.render = render;
app.refresh = refresh;
