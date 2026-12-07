/* Phase 13C.3: the extra fields in an account's editing sheet. Category (type + kind), "this is an
   estimate", when it was valued, which property a mortgage is for, and, on a property, its equity and
   the mortgages linked to it.

   These boxes use data-nwx (not data-f), so the generic input handler leaves them alone: a category
   sets two fields at once (type and kind) and tidies the ones that no longer apply, which a single
   setPath can't do. Every change is one ordinary save (changed), exactly like any other edit.

   Nothing here changes how anything is counted: that's model/wealth.js. A link is only a label that
   lets the app show equity; the property and the mortgage are each still counted once. */
import { app, changed, readOnly } from "./ctx.js";
import { esc } from "./dom.js";
import { K, tipq } from "./inputs.js";
import { ymd, blank } from "../model/util.js";
import { CATEGORIES, category, categoryOf, isMortgage, isProperty, valuedByDefault, valuationDue, KNOWN_TYPES } from "../model/wealth.js";

const GROUP_LABEL = { Money: "Cash and savings", Investments: "Investments and KiwiSaver", Property: "Property", Other: "Other assets", Owed: "Owed" };
/** Which kinds of thing can be an estimate: what you'd value, not read off a statement. */
export const canEstimate = type => ["Investment", "Super", "Property", "Asset"].includes(type);
const CAT_HELP = "Everyday: bills come out of it. Savings: where goal money lives. Investments: shares and funds, which feed the Invest tab. KiwiSaver or super: retirement savings. Property and other assets: counted at the value you enter. Owed: debts, entered as positive numbers.";
const accounts = () => app.state.nw.accounts;
const nameOf = a => a.name || (isProperty(a) ? "Unnamed property" : "Unnamed account");

function categorySelect(a, dis) {
  const cur = categoryOf(a), groups = [...new Set(CATEGORIES.map(c => c.group))];
  // A property saved with no kind (or one this version doesn't know) still shows as a property
  const extra = !KNOWN_TYPES.includes(a.type) ? `<option value="" selected disabled>Not recognised (${esc(a.type || "no type")})</option>`
    : !cur ? `<option value="" selected disabled>${esc(a.type)}</option>` : "";
  return `<label class="bs-field"><span>Category ${tipq(CAT_HELP)}</span><select class="bs-in" data-nwx="cat" data-i="${esc(a.id)}"${dis}>${extra}${groups.map(g => `<optgroup label="${esc(GROUP_LABEL[g] || g)}">${CATEGORIES.filter(c => c.group === g).map(c => `<option value="${c.id}"${cur && cur.id === c.id ? " selected" : ""}>${esc(c.label)}</option>`).join("")}</optgroup>`).join("")}</select>
    ${!KNOWN_TYPES.includes(a.type) ? `<small class="bs-sub">This was saved by a newer version of the app, so it isn’t counted here. Update the app to see it, or pick a category to count it now.</small>` : ""}</label>`;
}

function estimateFields(a, dis) {
  if (!canEstimate(a.type)) return "";
  const due = valuationDue(a, app.today);
  return `<div class="bs-field nw-est-box"><label class="switch-row"><span><b>This is an estimate</b><small>Your best guess, like a valuation. It’s marked “Est.” so you can tell it from a known balance.</small></span>
      <input type="checkbox" role="switch" data-nwx="est" data-i="${esc(a.id)}"${a.est === true ? " checked" : ""}${dis}></label>
    ${a.est === true ? `<label class="nw-valued"><span>Valued <small>(optional)</small></span><input class="bs-in" type="date" data-nwx="valued" data-i="${esc(a.id)}" value="${esc(a.valued || "")}"${dis}></label>
      ${due ? `<p class="bs-note nw-due">This estimate is over a year old. Update the value if it’s changed.</p>` : ""}` : ""}</div>`;
}

function propertyLink(a, dis) {
  if (!isMortgage(a)) return "";
  const props = accounts().filter(isProperty), cur = props.find(p => p.id === a.property);
  return `<label class="bs-field"><span>Which property? <small>(optional)</small></span><select class="bs-in" data-nwx="property" data-i="${esc(a.id)}"${dis}>
      <option value=""${cur ? "" : " selected"}>Not linked</option>${props.map(p => `<option value="${esc(p.id)}"${cur && cur.id === p.id ? " selected" : ""}>${esc(nameOf(p))}</option>`).join("")}</select>
    <small class="bs-sub">${props.length ? "Linking shows the property’s equity. Both are still counted once." : "Add the property as an asset to link them and see its equity."}</small></label>
    <p class="bs-note nw-info">Your repayments are separate. If you’d like them in your plan, add them to your bills.</p>`;
}

function equityFields(a, dis) {
  if (!isProperty(a)) return "";
  const L = accounts(), ms = L.filter(m => isMortgage(m) && m.property === a.id), others = L.filter(m => isMortgage(m) && m.property !== a.id);
  const k = x => `nw.${a.id}.eq.${x}`, ro = !!dis;
  return `<div class="bs-field"><span class="bs-label">Mortgages on this property</span>
    ${ms.length ? `<div class="nw-eq in-sheet">
      <span class="nw-eq-bar" aria-hidden="true"><span data-k="${esc(k("bar"))}"></span></span>
      <p><span>Value</span><span>${K(k("v"))}</span></p>
      <ul class="nw-linked">${ms.map(m => `<li><span>${esc(nameOf(m))}</span><span class="nw-linked-amt">${blank(m.balance) ? "no amount yet" : "−" + K(`nw.${m.id}.v`)}</span>${ro ? "" : `<button class="ind-link" type="button" data-nwx-unlink="${esc(m.id)}" aria-label="Unlink ${esc(nameOf(m))}">Unlink</button>`}</li>`).join("")}</ul>
      <p class="t"><span>Equity</span><span>${K(k("e"))}</span></p>${K(k("note"), "nw-eq-note")}</div>`
      : `<p class="bs-note">No mortgage linked. Link one to see this property’s equity.</p>`}
    ${ro || !others.length ? "" : `<select class="bs-in" data-nwx="link" data-i="${esc(a.id)}" aria-label="Link a mortgage to ${esc(nameOf(a))}"><option value="" selected>+ Link a mortgage…</option>${others.map(m => { const p = L.find(x => x.id === m.property && isProperty(x)); return `<option value="${esc(m.id)}">${esc(nameOf(m))}${p ? ` (now linked to ${esc(nameOf(p))})` : ""}</option>`; }).join("")}</select>`}
    <small class="bs-sub">Equity is shown for information. Your net worth counts the property and each mortgage once.</small></div>`;
}

/** The sheet's extra fields for an account (dis: the " disabled" attribute for viewers, or ""). */
export function wealthFields(a, dis = "") {
  return categorySelect(a, dis) + estimateFields(a, dis) + propertyLink(a, dis) + equityFields(a, dis);
}

/** Set an account's category: its type and kind, tidying fields that no longer apply. */
export function setCategory(a, id) {
  const c = category(id); if (!c) return false;
  const wasType = a.type;
  a.type = c.type;
  if (c.kind) a.kind = c.kind; else delete a.kind;
  if (!isMortgage(a)) delete a.property;
  if (!canEstimate(a.type)) { delete a.est; delete a.valued; }
  else if (valuedByDefault(a.type) && !valuedByDefault(wasType) && a.est === undefined) a.est = true; // a home or a car is usually a guess
  // A property that becomes something else: mortgages pointing at it keep the link (it's ignored, not
  // lost), so changing it back brings the equity back.
  return true;
}

export function initWealthEdit() {
  document.addEventListener("change", e => {
    const el = e.target; if (!el.dataset || !el.dataset.nwx || readOnly()) return;
    const a = accounts().find(x => x.id === el.dataset.i); if (!a) return;
    const f = el.dataset.nwx;
    if (f === "cat") { if (!setCategory(a, el.value)) return; }
    else if (f === "est") {
      if (el.checked) { a.est = true; if (!a.valued && !blank(a.balance)) a.valued = ymd(app.today); }
      else { delete a.est; delete a.valued; }
    } else if (f === "valued") { if (el.value) a.valued = el.value; else delete a.valued; }
    else if (f === "property") { if (el.value) a.property = el.value; else delete a.property; }
    else if (f === "link") { const m = accounts().find(x => x.id === el.value && isMortgage(x)); if (!m) return; m.property = a.id; }
    else return;
    changed({ full: true });
  });
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-nwx-unlink]"); if (!b || readOnly()) return;
    const m = accounts().find(x => x.id === b.dataset.nwxUnlink); if (!m || !m.property) return;
    delete m.property; changed({ full: true });
  });
}
