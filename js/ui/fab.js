/* Phase 14B: the contextual + button (FAB).

   One round button with a plus and no visible words, in the same place on every tab where you can
   create something. Its accessible name says what it adds. It doesn't have its own create logic: it
   carries the same data-* hook the old inline "+ Add" buttons carried, so the existing click handlers
   (ui/budget-sheets.js, ui/wealth-add.js) do exactly what they did before.

   - Home: opens a short Quick Add menu (Expense, Goal, Allocation, Asset or debt). Each item switches to
     that tab and runs the same action as the + there.
   - Budget, Expenses, Goals, Wealth > Accounts: the tab's own create flow.
   - Wealth > Investments and History, viewers, reorder mode, the setup guide, signed out: no button.

   Placement (14A.1): floating just above the bottom-right corner of the tab bar, separate from the five
   tabs. The tab bar's real height is measured (it grows with larger text and includes the iPhone home
   indicator), so the + always sits clear of it, and pages scroll far enough that their last row clears it. */
import { app, readOnly } from "./ctx.js";
import { $ } from "./dom.js";
import { budgetUI } from "./budget-sheets.js";
import { goalPots } from "./views/goals.js";
import { calm } from "./motion.js";

/** What the + does on each tab: an accessible name and the data-* hook of the existing create flow. */
export function fabFor(tab, S = app.state) {
  switch (tab) {
    case "home": return { label: "Add to your budget", menu: true };
    case "budget": return { label: "Add allocation", attr: ["data-acc-new", ""] };
    case "spending": return { label: "Add expense", attr: ["data-sp-new", "Flexible"] };
    case "goals": return { label: "Add goal", attr: ["data-goal-new", goalPots(S).length > 1 ? "pick" : "gj"], popup: true };
    case "networth": return { label: "Add asset or debt", attr: ["data-nw-new", ""] };
    default: return null; // invest, progress: nothing to create there
  }
}

/** The Quick Add items on Home: where each goes and which control there it presses. */
export const QUICK_ADD = [
  { label: "Expense", go: "spending", click: "[data-sp-new]", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  { label: "Goal", go: "goals", click: "[data-goal-new]", icon: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" },
  { label: "Allocation", go: "budget", click: "[data-acc-new]", icon: "M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z" },
  { label: "Asset or debt", go: "networth", click: "[data-nw-new]", icon: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" },
];

const shown = () => !!(app.session && app.household && !app.setup && !readOnly() && !budgetUI().reorder && !document.body.classList.contains("signed-out"));

/** Called after every render: show, hide and point the + at this tab's create flow. */
export function updateFab() {
  const b = $("#fab"); if (!b) return;
  // pages keep room at the bottom for the + whenever this person can add things, so the layout doesn't jump between tabs
  document.body.classList.toggle("fab-slot", !!(app.session && app.household && !app.setup && !readOnly() && !document.body.classList.contains("signed-out")));
  const cfg = shown() ? fabFor(app.tab) : null;
  for (const a of ["data-acc-new", "data-sp-new", "data-goal-new", "data-nw-new"]) b.removeAttribute(a); // a hidden + carries no create hook
  if (!cfg) { closeMenu(false); b.hidden = true; document.body.classList.remove("fab-on"); return; }
  if (cfg.attr) b.setAttribute(cfg.attr[0], cfg.attr[1]);
  b.setAttribute("aria-label", cfg.label);
  if (cfg.menu) { b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", String(menuOpen())); b.setAttribute("aria-controls", "fabMenu"); }
  else if (cfg.popup && cfg.attr[1] === "pick") { b.setAttribute("aria-haspopup", "dialog"); b.removeAttribute("aria-controls"); b.removeAttribute("aria-expanded"); }
  else { b.removeAttribute("aria-haspopup"); b.removeAttribute("aria-expanded"); b.removeAttribute("aria-controls"); }
  if (!cfg.menu) closeMenu(false);
  b.hidden = false;
  document.body.classList.add("fab-on");
}

/* ---------- Quick Add menu (Home) ---------- */
const menuOpen = () => { const m = $("#fabMenu"); return !!(m && !m.hidden); };
function openMenu() {
  const m = $("#fabMenu"), b = $("#fab"); if (!m || !b) return;
  m.innerHTML = QUICK_ADD.map(i => `<button type="button" role="menuitem" tabindex="-1" data-home-go="${i.go}" data-home-click="${i.click}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${i.icon}"/></svg><span>${i.label}</span></button>`).join("");
  m.hidden = false; $("#fabBack").hidden = false;
  b.setAttribute("aria-expanded", "true"); b.classList.add("open");
  m.classList.toggle("calm", calm());
  m.querySelector("[role=menuitem]").focus();
}
export function closeMenu(focusFab = true) {
  const m = $("#fabMenu"), b = $("#fab"); if (!m || m.hidden) return;
  m.hidden = true; m.innerHTML = ""; $("#fabBack").hidden = true;
  if (b) { b.classList.remove("open"); if (b.hasAttribute("aria-expanded")) b.setAttribute("aria-expanded", "false"); if (focusFab && !b.hidden) b.focus(); }
}

/** Keeps --nav-h equal to the tab bar's real height (it wraps onto two lines with very large text). */
function watchNav() {
  const nav = $("#tabs"); if (!nav) return;
  const set = () => { const h = getComputedStyle(nav).flexDirection !== "column" && (nav.offsetParent || getComputedStyle(nav).position === "fixed") ? nav.getBoundingClientRect().height : 0; document.documentElement.style.setProperty("--nav-h", Math.round(h) + "px"); };
  if (typeof ResizeObserver === "function") new ResizeObserver(set).observe(nav);
  addEventListener("resize", set); set();
}

export function initFab() {
  watchNav();
  let fromFab = false;
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("#fab");
    if (b) {
      fromFab = true;
      if (b.getAttribute("aria-haspopup") === "menu") { e.stopPropagation(); if (menuOpen()) closeMenu(); else openMenu(); }
      return;
    }
    if (menuOpen() && (e.target.closest("#fabMenu [role=menuitem]") || !e.target.closest("#fabMenu"))) closeMenu(!e.target.closest("#fabMenu"));
  });
  // Opened from the +: when the sheet closes, focus comes back to the + (the old inline buttons are gone)
  $("#sheet").addEventListener("close", () => {
    if (!fromFab) return; fromFab = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { const a = document.activeElement, b = $("#fab"); if (b && !b.hidden && (!a || a === document.body)) b.focus({ preventScroll: true }); }));
  });
  document.addEventListener("keydown", e => {
    if (!menuOpen()) return;
    const items = [...document.querySelectorAll("#fabMenu [role=menuitem]")], i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); closeMenu(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = items.length; items[(i + (e.key === "ArrowDown" ? 1 : n - 1) + n) % n].focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); items[e.key === "Home" ? 0 : items.length - 1].focus(); }
    else if (e.key === "Tab") closeMenu(false);
  });
  addEventListener("hashchange", () => closeMenu(false));
}
