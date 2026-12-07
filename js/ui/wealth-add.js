/* Phase 13C.3: adding something to Wealth. "What would you like to add?" → an asset or a liability →
   a category → a short form → Add.

   Unlike the other Add buttons, nothing is saved until you press Add: the form holds the new item on
   its own (its boxes have no data-f, so the generic input handler ignores them), then the complete
   record is added in one change and one save. So cancelling leaves nothing behind, and a property
   you didn't add can never move the budget to the newer format (model/wealth.js needsWealthFormat). */
import { app, changed, readOnly } from "./ctx.js";
import { $, esc, toast } from "./dom.js";
import { nextPos, isShared } from "../model/schema.js";
import { uid, ymd, blank } from "../model/util.js";
import { money } from "../model/format.js";
import { CATEGORIES, category, isMortgage, isProperty, valuedByDefault, amountProblem, roundCents } from "../model/wealth.js";
import { nwIconOf, nwType } from "./views/networth.js";
import { canEstimate } from "./wealth-edit.js";

const CHEV = '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>';
const MINUS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 8h10"/></svg>';
const ASSET_GROUPS = [["Money", "Money"], ["Investments", "Investments"], ["Property", "Property"], ["Other", "Other"]];
/** Group keys on the Wealth page (and older type names) → which side the Add flow starts on. */
const SIDE = { asset: "asset", liability: "liability", cash: "asset", long: "asset", prop: "asset", other: "asset", owed: "liability", Savings: "asset", Investment: "asset", Debt: "liability" };
const ADD_WORD = { home: "Add home", rental: "Add property", vehicle: "Add vehicle", business: "Add business", otherAsset: "Add asset", mortgage: "Add mortgage", rentalMortgage: "Add mortgage",
  student: "Add student loan", personal: "Add loan", card: "Add credit card", vehicleFinance: "Add loan" };
const HELP = {
  everyday: "What’s in it now, from your banking app.", savings: "What’s in it now, from your banking app.", term: "The amount invested, from your bank.",
  shares: "What your shares or ETFs are worth now.", fund: "What the fund is worth now, from your provider.", kiwisaver: "From your KiwiSaver provider’s app or statement.",
  home: "Your best guess, like a recent valuation. You can update it any time.", rental: "Your best guess, like a recent valuation. You can update it any time.",
  vehicle: "Roughly what you could sell it for.", business: "Your best guess at what your share is worth.", otherAsset: "Roughly what it’s worth.",
  mortgage: "What you still owe, as a positive number. We subtract it.", rentalMortgage: "What you still owe, as a positive number. We subtract it.",
  student: "From myIR or your latest statement.", card: "The balance owing, from your banking app.", bnpl: "What you still have to pay back.",
};
const NOTE = {
  mortgage: "Your repayments are separate. If you’d like them in your plan, add them to your bills.",
  rentalMortgage: "Your repayments are separate. If you’d like them in your plan, add them to your bills.",
  student: "Repayments that come out of your pay automatically don’t need to go in your bills.",
};
const INFO = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 7.3V11M8 5.2v.1"/></svg>';

let W = null; // { step: "side" | "cats" | "form", side, cat, opener, err }
const accounts = () => app.state.nw.accounts;
/** A suggested name nobody else uses ("KiwiSaver 2"): goals find accounts by name, so names stay different. */
const freeName = base => { const used = new Set(accounts().map(a => String(a.name || "").trim().toLowerCase())); let nm = base, k = 2; while (used.has(nm.toLowerCase())) nm = `${base} ${k++}`; return nm; };
const nameOf = a => a.name || (isProperty(a) ? "Unnamed property" : "Unnamed account");
const icon = c => `<span class="ex-ic" style="--cat:${nwType(c.type).col}" aria-hidden="true">${nwIconOf({ type: c.type, kind: c.kind })}</span>`;

function head(title, back) {
  return `<div class="sheet-head wa-head">${back ? `<button class="btn ghost small wa-back" type="button" data-wa-back aria-label="Back">‹ Back</button>` : ""}<h3 tabindex="-1">${esc(title)}</h3><button class="btn icon" type="button" data-sheet="close" aria-label="Close">✕</button></div>`;
}

function sideStep() {
  return head("What would you like to add?") + `<div class="sheet-body wa" data-wealth-add>
    <button class="wa-choice" type="button" data-wa-side="asset"><span class="ex-ic wa-plus" aria-hidden="true">${PLUS}</span><span><b>An asset</b><small>Something you own: bank accounts, KiwiSaver, property, a car</small></span>${CHEV}</button>
    <button class="wa-choice" type="button" data-wa-side="liability"><span class="ex-ic wa-minus" aria-hidden="true">${MINUS}</span><span><b>A liability</b><small>Something you owe: a mortgage, loans, credit cards</small></span>${CHEV}</button></div>`;
}

function catsStep() {
  const tile = c => `<button class="wa-tile" type="button" data-wa-cat="${c.id}">${icon(c)}<span>${esc(c.label)}</span></button>`;
  const body = W.side === "asset"
    ? ASSET_GROUPS.map(([g, t]) => `<h4>${esc(t)}</h4><div class="wa-grid">${CATEGORIES.filter(c => c.group === g).map(tile).join("")}</div>`).join("")
    : `<div class="wa-grid">${CATEGORIES.filter(c => c.group === "Owed").map(tile).join("")}</div>`;
  return head(W.side === "asset" ? "Add an asset" : "Add a liability", true) + `<div class="sheet-body wa" data-wealth-add><div class="wa-cats">${body}</div></div>`;
}

function formStep() {
  const c = category(W.cat), S = app.state, debt = c.type === "Debt", est = canEstimate(c.type) && W.est;
  const amtLabel = debt ? "Amount owed" : est ? "Estimated value" : valuedByDefault(c.type) ? "Value" : "Balance";
  const props = accounts().filter(isProperty), free = accounts().filter(m => isMortgage(m) && !accounts().some(p => isProperty(p) && p.id === m.property));
  const err = W.err || "";
  const people = isShared(S) ? [["", "Shared"], ...S.people.map(p => [p.id, p.name || "Unnamed"])] : null;
  return head(c.label, true) + `<div class="sheet-body wa bsheet-like" data-wealth-add><form class="wa-form" novalidate>
    <label class="bs-field"><span>Name</span><input class="bs-in" type="text" id="waName" value="${esc(W.name ?? freeName(c.short || c.label))}" autocomplete="off" maxlength="80"></label>
    <label class="bs-field"><span>${amtLabel} <small>(optional)</small></span><span class="unit wide nw-bal"><i>$</i><input type="text" inputmode="decimal" id="waAmt" value="${esc(W.amt || "")}" placeholder="0.00" aria-describedby="waAmtHelp waAmtErr"${err ? ' aria-invalid="true"' : ""}></span>
      <small class="bs-sub" id="waAmtHelp">${esc(HELP[c.id] || "")}${blank(W.amt) ? " Leave it blank if you’re not sure yet: it won’t be counted until you add it." : ""}</small>
      <span class="bs-err on" id="waAmtErr" role="alert">${esc(err)}</span></label>
    ${people ? `<fieldset class="bs-field"><legend>Whose</legend><div class="seg seg-radio wrap">${people.map(([v, l]) => `<label><input type="radio" name="waOwner" value="${esc(v)}"${(W.owner || "") === v ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>
      <small class="bs-sub">Just a label: it doesn’t change any totals.</small></fieldset>` : ""}
    ${canEstimate(c.type) ? `<div class="bs-field nw-est-box"><label class="switch-row"><span><b>This is an estimate</b><small>It’s marked “Est.” so you can tell it from a known balance.</small></span><input type="checkbox" role="switch" id="waEst"${est ? " checked" : ""}></label>
      ${est ? `<label class="nw-valued"><span>Valued <small>(optional)</small></span><input class="bs-in" type="date" id="waValued" value="${esc(W.valued ?? ymd(app.today))}"></label>` : ""}</div>` : ""}
    ${isMortgage({ type: c.type, kind: c.kind }) ? `<label class="bs-field"><span>Which property? <small>(optional)</small></span><select class="bs-in" id="waProp"><option value="">Not linked</option>${props.map(p => `<option value="${esc(p.id)}"${W.prop === p.id ? " selected" : ""}>${esc(nameOf(p))}</option>`).join("")}</select>
      <small class="bs-sub">${props.length ? "Linking shows the property’s equity. Both are still counted once." : "Add the property as an asset to link them and see its equity."}</small></label>` : ""}
    ${c.type === "Property" && free.length ? `<fieldset class="bs-field"><legend>Mortgage on this property <small>(optional)</small></legend><ul class="wa-links">${free.map(m => `<li><label class="wa-link"><input type="checkbox" name="waLink" value="${esc(m.id)}"${(W.links || []).includes(m.id) ? " checked" : ""}><span><b>${esc(nameOf(m))}</b><small>${blank(m.balance) ? "No amount yet" : money(Number(m.balance)) + " owed"}</small></span></label></li>`).join("")}</ul>
      <small class="bs-sub">Linking shows this property’s equity. Each is still counted once.</small></fieldset>` : ""}
    ${NOTE[c.id] ? `<p class="bs-note nw-info">${INFO}<span>${esc(NOTE[c.id])}</span></p>` : ""}
    <button class="btn primary block wa-add" type="submit">${esc(ADD_WORD[c.id] || (debt ? "Add debt" : "Add account"))}</button>
  </form></div>`;
}

function draw(focus = "head") {
  const d = $("#sheet");
  d.innerHTML = W.step === "side" ? sideStep() : W.step === "cats" ? catsStep() : formStep();
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  const el = focus === "head" ? d.querySelector(".sheet-head h3") : d.querySelector(focus);
  if (el) { el.focus({ preventScroll: true }); if (el.id === "waName") el.select(); }
}

/** Open the Add flow. preset: a side ("asset" / "liability"), a Wealth group key, or "" to ask. */
export function openWealthAdd(preset = "", opener = null) {
  if (readOnly()) return;
  const side = SIDE[preset] || null;
  W = { step: side ? "cats" : "side", side, cat: null, opener: opener && opener.matches && opener.matches("[data-nw-new]") ? opener.dataset.nwNew ?? "" : null };
  draw();
}
export const wealthAddOpen = () => !!W && $("#sheet").open && !!$("#sheet [data-wealth-add]");

/** Read what's typed so a redraw (the estimate switch) keeps it. */
function keep() {
  const v = id => { const el = $(`#${id}`); return el ? el.value : undefined; };
  W.name = v("waName") ?? W.name; W.amt = v("waAmt") ?? W.amt; W.valued = v("waValued") ?? W.valued; W.prop = v("waProp") ?? W.prop;
  const o = $('#sheet input[name="waOwner"]:checked'); if (o) W.owner = o.value;
  const ls = [...document.querySelectorAll('#sheet input[name="waLink"]')]; if (ls.length) W.links = ls.filter(x => x.checked).map(x => x.value);
}
/** "12,000.50" or "$12000.5" → 12000.5; blank → null; anything else → NaN. */
const parseAmount = s => { const t = String(s ?? "").replace(/[$,\s]/g, ""); return t === "" ? null : /^-?\d*\.?\d+$/.test(t) || /^-?\d+\.$/.test(t) ? Number(t) : NaN; };

function add() {
  keep();
  const c = category(W.cat); if (!c || readOnly()) return;
  const v = parseAmount(W.amt);
  const problem = v !== null && Number.isNaN(v) ? "Enter a number" : amountProblem(v, c.type);
  if (problem) { W.err = problem; draw("#waAmt"); return; }
  const L = accounts();
  const rec = { id: uid(), name: String(W.name || "").trim() || freeName(c.short || c.label), type: c.type, balance: roundCents(v), pos: nextPos(L) };
  if (c.kind) rec.kind = c.kind;
  if (W.owner) rec.owner = W.owner;
  if (canEstimate(c.type) && W.est) { rec.est = true; if (W.valued) rec.valued = W.valued; }
  if (isMortgage(rec) && W.prop && L.some(p => p.id === W.prop && isProperty(p))) rec.property = W.prop;
  L.push(rec);
  if (c.type === "Property") (W.links || []).forEach(id => { const m = L.find(x => x.id === id && isMortgage(x)); if (m) m.property = rec.id; });
  W = null;
  $("#sheet").close();
  changed({ full: true });
  toast(`Added ${rec.name}`);
  requestAnimationFrame(() => { const row = document.querySelector(`[data-edit-nw="${CSS.escape(rec.id)}"]`); if (row) { row.scrollIntoView({ block: "nearest" }); row.focus({ preventScroll: true }); } });
}

export function initWealthAdd() {
  document.addEventListener("click", e => {
    if (!W || !e.target.closest || !e.target.closest("#sheet [data-wealth-add], #sheet .wa-head")) return;
    const t = e.target;
    const s = t.closest("[data-wa-side]"); if (s) { W.side = s.dataset.waSide; W.step = "cats"; draw(); return; }
    const c = t.closest("[data-wa-cat]");
    if (c) { const cat = category(c.dataset.waCat); W = { ...W, step: "form", cat: cat.id, est: valuedByDefault(cat.type), name: undefined, amt: "", owner: "", valued: undefined, prop: undefined, links: [], err: "" };
      // a new mortgage and exactly one property of the matching kind (home ↔ home mortgage, investment
      // property ↔ investment property mortgage): start linked to it (you can change it)
      const want = cat.kind === "mortgage" ? "home" : cat.kind === "rentalMortgage" ? "rental" : null;
      const props = want ? accounts().filter(p => isProperty(p) && p.kind === want) : []; if (props.length === 1) W.prop = props[0].id;
      draw("#waName"); return; }
    if (t.closest("[data-wa-back]")) { if (W.step === "form") { W.step = "cats"; W.err = ""; } else { W.step = "side"; } draw(); return; }
  });
  document.addEventListener("change", e => {
    if (!W || e.target.id !== "waEst") return;
    keep(); W.est = e.target.checked; draw("#waEst");
  });
  document.addEventListener("input", e => { if (W && e.target.id === "waAmt" && W.err) { W.err = ""; e.target.removeAttribute("aria-invalid"); const er = $("#waAmtErr"); if (er) er.textContent = ""; } });
  document.addEventListener("submit", e => { if (!W || !e.target.closest("#sheet .wa-form")) return; e.preventDefault(); add(); });
  $("#sheet").addEventListener("close", () => {
    if (!W) return;
    const back = W.opener; W = null; // closed without adding: nothing was saved
    if (back !== null) requestAnimationFrame(() => { const el = document.querySelector(back ? `[data-nw-new="${CSS.escape(back)}"]` : "[data-nw-new]"); if (el) el.focus({ preventScroll: true }); });
  });
}
