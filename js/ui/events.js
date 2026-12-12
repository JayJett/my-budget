/* Everything the user can do on the page: typing, clicking, dragging. Each change edits app.state
   and then calls changed(), which redraws and queues a save. */
import { app, changed, readOnly, TAB_HASH, WEALTH, tabFromHash } from "./ctx.js";
import { $, esc, toast, openPop, closePop, confirmDel } from "./dom.js";
import { fmtNum } from "./inputs.js";
import { list, render } from "./render.js";
import { addPerson, removePerson, renamePerson, nextPos, moveItem, MAX_PEOPLE } from "../model/schema.js";
import { uid, ymd, n, blank } from "../model/util.js";
import { pct, possessive } from "../model/format.js";
import { openMenu } from "./menu.js";
import { closeDrawer } from "./drawer.js";
import { startSetup } from "./onboarding.js";
import { calm } from "./motion.js";
import { closeHouseholdMenu } from "./household-menu.js";

/* Phase 7D: each tab remembers how far down you were, so coming back puts you where you left off.
   Switching tab also closes anything left open over the old one (an editing sheet, the menu, a
   confirm box), so the browser's Back button can't leave a sheet stranded over a different tab.
   Sheets save as you type, so closing one never loses anything. */
const tabScroll = {};
export function switchTab(t) {
  if (!t) return;
  tabScroll[app.tab] = window.scrollY;
  const navFocused = document.activeElement?.closest("#tabs,.wl-seg")?.classList.contains("wl-seg") ? ".wl-seg"
    : document.activeElement?.closest("#tabs") ? "#tabs" : "";
  const sheet = $("#sheet"); if (sheet && sheet.open) sheet.close();
  const dlg = $("#dlg"); if (dlg && dlg.open) $("#dlgNo").click();
  closePop(); closeDrawer({ focus: false }); closeHouseholdMenu();
  if (WEALTH.includes(t)) app.wealthTab = t; // Wealth reopens on the section you were last in
  app.tab = t;
  if (app.household) {
    render();
    // Phase 13A: a short fade as the new tab arrives (opacity only, so nothing moves under your finger)
    const a = $("#app"); if (a) { a.classList.remove("tab-in"); void a.offsetWidth; a.classList.add("tab-in"); }
  }
  if (navFocused) $(`${navFocused} [aria-selected="true"]`)?.focus({ preventScroll:true });
  window.scrollTo({ top: tabScroll[t] || 0 });
}

function readVal(el) {
  const t = el.dataset.t, raw = el.value;
  // Only real, finite numbers are kept (Phase 7D: "1e400" used to save as Infinity)
  const fin = x => Number.isFinite(x) ? x : null;
  if (t === "num") { const c = raw.replace(/[,$\s]/g, ""); return c === "" ? null : fin(Number(c)); }
  if (t === "pct") return raw === "" ? null : fin(Number(raw) / 100);
  if (t === "month") return raw === "" ? null : fin(Number(raw));
  return raw;
}
/** Set obj["a.b.c"] = v, creating objects along the way. */
function setPath(obj, path, v) {
  const p = path.split("."); let o = obj;
  for (let i = 0; i < p.length - 1; i++) { if (typeof o[p[i]] !== "object" || o[p[i]] === null) o[p[i]] = {}; o = o[p[i]]; }
  if (v === null && p.length > 1 && p[0] === "split") delete o[p[p.length - 1]]; else o[p[p.length - 1]] = v;
}
const allGoals = () => [app.state.goals.ef, ...app.state.goals.joint, ...Object.values(app.state.goals.personal).flat()];
const rowHasData = it => Object.entries(it).some(([k, v]) => !["id", "type", "period", "account", "due", "pos", "split", "owner", "role"].includes(k) && !blank(v) && v !== 0);

/** Add a blank row to a list (accounts, net-worth accounts, spending, goals). Returns its id. */
export function addRow(l) {
  const L = list(l), id = uid(), pos = nextPos(L);
  const defs = {
    acc: { id, name: "", type: "Personal", owner: null, role: null, split: {}, pos },
    nw: { id, name: "", type: "Savings", balance: null, pos },
    sp: { id, name: "", type: "Flexible", amount: null, period: "Fortnight", notes: "", due: null, aside: null, pos },
    gj: { id, name: "", target: null, saved: null, account: "", split: {}, deadline: "", pos },
  };
  L.push(defs[l] || { id, name: "", target: null, saved: null, account: "", pct: null, deadline: "", pos });
  return id;
}

/** Which fields need the whole tab redrawn when they change (they add or remove columns or labels). */
const REDRAW_ON_CHANGE = new Set(["type", "period", "note", "freq", "owner", "need", "adjustable"]);

export function initEvents() {
  document.addEventListener("input", e => {
    const el = e.target; if (!el.dataset || !el.dataset.f || readOnly()) return;
    const v = readVal(el), l = el.dataset.l, f = el.dataset.f;
    if (l === "root") setPath(app.state, f, v);
    else {
      const item = list(l)?.find(x => x.id === el.dataset.i); if (!item) return;
      if (l === "pp" && f === "name") renamePerson(app.state, item.id, v);
      else if (l === "pp" && f === "freq") item.freq = v;
      else {
        if (l === "nw" && f === "name") { const old = item.name; allGoals().forEach(g => { if (old && g.account === old) g.account = v; }); }
        // Phase 13C.3: balances are kept to the cent, and a new estimate is dated today (you can change the date)
        if (l === "nw" && f === "balance") {
          setPath(item, f, typeof v === "number" ? Math.round(v * 100) / 100 : v);
          if (item.est === true && !blank(v) && item.balance !== null) item.valued = ymd(app.today);
        } else setPath(item, f, v);
      }
    }
    changed();
  });
  // Show money without commas while editing. If the whole number was selected (e.g. after Tab),
  // keep it selected, so typing replaces it instead of adding to the end.
  document.addEventListener("focusin", e => {
    const el = e.target; if (!el.dataset || el.dataset.t !== "num" || !el.value.includes(",")) return;
    const all = el.selectionStart === 0 && el.selectionEnd === el.value.length;
    el.value = el.value.replace(/,/g, "");
    if (all) el.select();
  });
  document.addEventListener("focusout", e => { const el = e.target; if (el.dataset && el.dataset.t === "num") el.value = fmtNum(readVal(el)); });
  document.addEventListener("change", e => {
    const d = e.target.dataset || {};
    // (Phase 8 fix) A name typed in an open sheet is committed when the box loses focus, often because
    // you've just tapped "Done". Redrawing then would replace that button mid-tap and swallow the tap,
    // so it waits: closing the sheet redraws the tab anyway (ui/budget-sheets.js).
    if (d.l === "pp" && d.f === "name" && e.target.closest && e.target.closest("dialog[open]")) return;
    if (REDRAW_ON_CHANGE.has(d.f) || (d.l === "pp" && d.f === "name")) render();
  });

  document.addEventListener("click", async e => {
    const pop = $("#pop"), path = e.composedPath();
    if (!path.includes(pop) && !e.target.closest("#menuBtn") && !e.target.closest("[data-fill]") && !e.target.closest('[data-goal-new="pick"]')) closePop();
    if (path.includes(pop)) return;
    let tb = e.target.closest("[data-tab]");
    if (tb && tb.dataset.tab === "wealth") { // the Wealth button: the section you were last in (tapping it again: back to its top)
      const t = WEALTH.includes(app.tab) ? app.tab : app.wealthTab || "networth";
      if (t === app.tab) { tabScroll[app.tab] = 0; window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); return; }
      const h = TAB_HASH[t]; if (location.hash !== "#" + h) location.hash = h; else switchTab(t);
      return;
    }
    if (tb) {
      const h = TAB_HASH[tb.dataset.tab];
      // tapping the tab you're already on goes back to its top (like a phone app); otherwise switch
      if (tb.dataset.tab === app.tab) { tabScroll[app.tab] = 0; window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); return; }
      if (location.hash !== "#" + h) location.hash = h; else switchTab(tb.dataset.tab);
      return;
    }
    if (e.target.closest('[data-act="import"]')) { $("#importFile").click(); return; }
    if (e.target.closest('[data-act="setup"]') && !readOnly()) { startSetup(); render(); window.scrollTo({ top: 0 }); return; }
    if (e.target.closest("#menuBtn")) { openMenu(e.target.closest("#menuBtn")); return; }
    if (readOnly()) return;

    const va = e.target.closest("[data-viewas]");
    if (va) { app.state.viewAs = va.dataset.viewas; changed({ full: true }); return; }

    const fb = e.target.closest("[data-fill]");
    if (fb) {
      const pid = fb.dataset.fill, p = app.state.people.find(x => x.id === pid); if (!p) return;
      const rem = 1 - app.C.tot.pct[pid];
      const items = app.state.accounts.map(a => `<button class="item" type="button" data-acc="${esc(a.id)}">${esc(a.name || "Unnamed account")}<small>${blank(a.split[pid]) ? "0%" : pct(n(a.split[pid]), 1)} now, ${pct(n(a.split[pid]) + rem, 1)} after</small></button>`).join("");
      openPop(fb, `<div class="pop-h">Put the remaining ${pct(rem, 1)} of ${esc(possessive(p.name || "their"))} pay into</div>${items}`, b => {
        const a = app.state.accounts.find(x => x.id === b.dataset.acc); if (!a) return;
        a.split[pid] = Math.round((n(a.split[pid]) + rem) * 1e6) / 1e6; closePop(); changed({ full: true });
        toast(`${a.name || "Account"} now gets ${pct(a.split[pid], 1)} of ${possessive(p.name || "their")} pay`);
      });
      return;
    }

    if (e.target.closest("[data-addperson]")) {
      if (app.state.people.length >= MAX_PEOPLE) return;
      const p = addPerson(app.state, { name: "" });
      changed({ full: true });
      const inp = $(`[data-l="pp"][data-i="${CSS.escape(p.id)}"][data-f="name"]`); if (inp) inp.focus();
      return;
    }
    const rp = e.target.closest("[data-rmperson]");
    if (rp) {
      const store = app.store;
      const p = app.state.people.find(x => x.id === rp.dataset.rmperson); if (!p) return;
      const nm = p.name || "this person";
      if (!(await confirmDel(`Remove ${nm}?`, `${nm}’s pay, their percentages, their personal accounts and their personal goals will be removed from this budget. Everything else stays.`))) return;
      if (!store?.isActive() || readOnly()) return;
      removePerson(app.state, p.id); changed({ full: true }); toast(`${nm} removed`);
      return;
    }
    const sw = e.target.closest("[data-colour]");
    if (sw) { const p = app.state.people.find(x => x.id === sw.dataset.i); if (p) { p.colour = sw.dataset.colour; changed({ full: true }); } return; }

    const ad = e.target.closest("[data-add]");
    if (ad) {
      const l = ad.dataset.add, id = addRow(l);
      changed({ full: true });
      const inp = $(`[data-l="${CSS.escape(l)}"][data-i="${id}"][data-f="name"]`); if (inp) inp.focus();
      return;
    }
    const dl = e.target.closest("[data-del]");
    if (dl) {
      const store = app.store;
      const L = list(dl.dataset.del), i = L.findIndex(x => x.id === dl.dataset.i); if (i < 0) return;
      // A net-worth account that goals point at: say which goals, and what happens to them (nothing is deleted with it)
      const used = dl.dataset.del === "nw" && !blank(L[i].name) ? allGoals().filter(g => !blank(g.name) && g.account === L[i].name).map(g => g.name) : [];
      // A property with mortgages linked to it: the mortgages stay (and are still counted), just unlinked
      const tied = dl.dataset.del === "nw" && L[i].type === "Property" ? L.filter(m => m.type === "Debt" && m.property === L[i].id) : [];
      const msg = used.length ? `${used.length === 1 ? `The goal “${used[0]}” uses` : `${used.length} goals (${used.join(", ")}) use`} this account. ${used.length === 1 ? "It keeps its" : "They keep their"} saved amounts, but you’ll need to pick another savings account on the Goals tab. The balance will be cleared for everyone in the household.`
        : tied.length ? `${tied.length === 1 ? `The mortgage “${tied[0].name || "Unnamed"}” is` : `${tied.length} mortgages are`} linked to it. ${tied.length === 1 ? "It stays, and is still counted in what you owe," : "They stay, and are still counted in what you owe,"} but won’t be linked to a property. Its value will be cleared for everyone in the household.`
        : "Its numbers will be cleared for everyone in the household.";
      if ((rowHasData(L[i]) || used.length || tied.length) && !(await confirmDel(`Remove “${L[i].name || "this row"}”?`, msg))) return;
      if (!store?.isActive() || readOnly()) return;
      const current = list(dl.dataset.del), index = current.findIndex(x => x.id === dl.dataset.i);
      if (index < 0) return;
      const gone = current[index];
      if (dl.dataset.del === "nw" && gone.type === "Property") current.forEach(m => { if (m.type === "Debt" && m.property === gone.id) delete m.property; });
      current.splice(index, 1); changed({ full: true }); return;
    }
    const mv = e.target.closest("[data-move]");
    if (mv) {
      const L = list(mv.dataset.l), i = L.findIndex(x => x.id === mv.dataset.i), j = i + (mv.dataset.move === "up" ? -1 : 1);
      if (i < 0 || j < 0 || j >= L.length) return;
      moveItem(L, i, j); changed({ full: true });
      const again = $(`[data-move="${mv.dataset.move}"][data-l="${CSS.escape(mv.dataset.l)}"][data-i="${CSS.escape(mv.dataset.i)}"]`); if (again) again.focus();
      return;
    }
    const efb = e.target.closest("[data-ef]");
    if (efb) { app.state.goals.ef.target = Math.round(app.C.mCommitted * Number(efb.dataset.ef)); changed({ full: true }); toast(`Emergency fund target set to ${efb.dataset.ef} months`); return; }
    if (e.target.id === "noteX") { app.state.note = ""; changed({ full: true }); return; }
    if (e.target.id === "revToday") { app.state.nw.reviewed = ymd(app.today); changed({ full: true }); return; }
  });

  /* ---------- drag to reorder (mouse, touch, or arrow keys on the handle) ---------- */
  let drag = null;
  document.addEventListener("pointerdown", e => {
    const g = e.target.closest(".grip"); if (!g || readOnly()) return;
    e.preventDefault();
    const tr = g.closest("tr");
    drag = { l: g.dataset.grip, id: g.dataset.i, tr, tb: tr.parentElement, target: null, store: app.store };
    tr.classList.add("dragging"); document.body.classList.add("is-dragging");
    try { g.setPointerCapture(e.pointerId); } catch (_) {}
  });
  document.addEventListener("pointermove", e => {
    if (!drag?.store?.isActive()) return;
    const rows = [...drag.tb.children]; let idx = rows.length;
    for (let k = 0; k < rows.length; k++) { const b = rows[k].getBoundingClientRect(); if (e.clientY < b.top + b.height / 2) { idx = k; break; } }
    rows.forEach(r => r.classList.remove("drop-before", "drop-after"));
    if (idx < rows.length) rows[idx].classList.add("drop-before"); else rows[rows.length - 1].classList.add("drop-after");
    drag.target = idx;
  });
  const endDrag = commit => {
    if (!drag) return;
    document.body.classList.remove("is-dragging");
    if (!drag.store?.isActive() || readOnly()) { drag = null; return; }
    const L = list(drag.l), from = L.findIndex(x => x.id === drag.id), to = drag.target;
    const moved = commit && to !== null && from > -1 && (to > from ? to - 1 : to) !== from;
    if (moved) moveItem(L, from, to > from ? to - 1 : to);
    drag = null;
    if (moved) changed({ full: true }); else render();
  };
  document.addEventListener("pointerup", () => endDrag(true));
  document.addEventListener("pointercancel", () => endDrag(false));
  document.addEventListener("keydown", e => {
    const g = e.target.closest && e.target.closest(".grip"); if (!g || (e.key !== "ArrowUp" && e.key !== "ArrowDown") || readOnly()) return;
    e.preventDefault();
    const L = list(g.dataset.grip), i = L.findIndex(x => x.id === g.dataset.i), j = i + (e.key === "ArrowUp" ? -1 : 1);
    if (i < 0 || j < 0 || j >= L.length) return;
    moveItem(L, i, j); changed({ full: true });
    const ng = $(`.grip[data-grip="${CSS.escape(g.dataset.grip)}"][data-i="${CSS.escape(g.dataset.i)}"]`); if (ng) ng.focus();
  });

  document.addEventListener("keydown", e => {
    const t = e.target.closest("[role=tab]"), group = t?.closest("#tabs,.wl-seg");
    const vertical = group?.id === "tabs" && matchMedia("(min-width: 64rem)").matches;
    const key = vertical ? ({ArrowUp:"ArrowLeft",ArrowDown:"ArrowRight"}[e.key] || e.key) : e.key;
    if (!group || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    const tabs = [...group.querySelectorAll("[role=tab]")];
    const i = tabs.indexOf(t), n = tabs.length;
    const next = key === "Home" ? 0 : key === "End" ? n - 1 : (i + (key === "ArrowRight" ? 1 : -1) + n) % n;
    e.preventDefault();
    tabs[next].focus(); // arrows explore; Enter/Space follow the existing tab route
  });

  window.addEventListener("hashchange", () => {
    const t = tabFromHash();
    // an old address (#net-worth, #investments, #progress, #joint-spending): show the new one instead
    if (t && location.hash !== "#" + TAB_HASH[t]) history.replaceState(null, "", "#" + TAB_HASH[t]);
    if (t && t !== app.tab) switchTab(t);
  });
  // a mouse wheel over a focused % box would quietly change the number: scroll the page instead
  document.addEventListener("wheel", e => { const el = e.target; if (el.matches && el.matches('input[type="number"]') && el === document.activeElement) el.blur(); }, { passive: true });
}
