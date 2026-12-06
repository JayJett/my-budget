/* Setup (Phase 13C.1): five short steps from a new household to a payday plan you can use.

     1 Your budget      who it's for, and first names (before the household exists, this is the
                        create-household screen in ui/auth.js, drawn with suFrame() below)
     2 Your income      each person's take-home pay, how often, last payday
     3 Your bills       regular bills (shared bills, for a couple), or a truthful "none"
     4 Your accounts    real accounts and debts, three sections, each added to or truthfully "none"
     5 Your payday plan a plan built around the bills, where each part goes, then Confirm

   Setup is required for a household whose budget is empty, and only then: a budget that exists is
   never sent here and never replaced. Answers are a draft kept on this device (sync/setup-draft.js,
   tied to you and this household) until "Confirm my plan" saves the whole budget in one go. Nothing
   is guessed: no pay, bill, account, balance or destination is filled in for you. The thinking lives
   in model/setup.js; the money rules are the app's own (compute, paydayPlan, readiness). */
import { app, changed, TAB_HASH } from "./ctx.js";
import { $, esc, toast } from "./dom.js";
import * as M from "../model/setup.js";
import { nextPayday } from "../model/paydate.js";
import { money } from "../model/format.js";
import { WORDS, freqToView, perYear, BILL_PERIODS } from "../model/periods.js";
import { n, blank, ymd, uid } from "../model/util.js";
import { ALL as SUGGESTED, byKey } from "../model/suggestions.js";
import { DEST_TYPES } from "../model/payday.js";
import { itemIcon } from "./icons.js";
import { holdUndoForSetup } from "./history.js";
import { calm } from "./motion.js";
import { feedback } from "./feedback.js";
import { markTour } from "./tour.js";
import { loadDraft, saveDraft, clearDraft, takeNames } from "../sync/setup-draft.js";

/* ---------- icons (no logo or wordmark anywhere in setup) ---------- */
const svg = (d, w = 1.6) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  solo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="5.2" r="2.6"/><path d="M3 13.8a5 5 0 0 1 10 0"/></svg>',
  with: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="5.6" cy="5.4" r="2.2"/><circle cx="11" cy="6" r="1.8"/><path d="M1.8 13.6a3.8 3.8 0 0 1 7.6 0M9.4 10.4a3 3 0 0 1 4.8 2.6"/></svg>',
  join: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3.5" width="12" height="9" rx="1.6"/><path d="M2.4 4.2L8 8.6l5.6-4.4"/></svg>',
};
const I = {
  back: svg('<path d="M10 3L5 8l5 5"/>', 1.8),
  cal: svg('<rect x="2.5" y="3.5" width="11" height="10" rx="2"/><path d="M2.5 6.8h11M5.5 2v3M10.5 2v3"/>'),
  check: svg('<path d="M3.5 8.5l3 3 6-7"/>', 2.2),
  info: svg('<circle cx="8" cy="8" r="6"/><path d="M8 7.2v3.6M8 5.1v.1"/>'),
  alert: svg('<circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.8M8 11v.1"/>', 1.7),
  plus: svg('<path d="M8 3v10M3 8h10"/>', 2),
  x: svg('<path d="M4 4l8 8M12 4l-8 8"/>', 1.8),
  card: svg('<rect x="2" y="4" width="12" height="8.5" rx="1.8"/><path d="M2 7h12M4.5 10h2.5"/>'),
  piggy: svg('<path d="M3 8.5a4.5 4 0 0 1 8.4-2l1.6-.5v2.3l1 .7v2h-1.4L11 13H9.5v-1.2h-3V13H5l-.8-2A3.6 3.6 0 0 1 3 8.5z"/>'),
  leaf: svg('<path d="M3 13c0-6 4-9.5 10-10-.5 6-4 10-10 10zM3 13l5-5"/>'),
  trend: svg('<path d="M2 12l4-4 3 2.5L14 5M10.5 5H14v3.5"/>'),
  owe: svg('<rect x="2" y="4" width="12" height="8.5" rx="1.8"/><path d="M5.5 8.2h5"/>'),
  move: svg('<path d="M2.5 8h10M9 4.5L12.5 8 9 11.5"/>'),
  stay: svg('<rect x="2" y="4" width="12" height="8.5" rx="1.8"/><path d="M5.5 8.4l1.8 1.8 3.4-3.6"/>'),
  bill: svg('<path d="M4 2.5h8v11l-2-1.2-2 1.2-2-1.2-2 1.2z"/><path d="M6 6h4M6 8.5h4"/>'),
};
const ACC_ICON = { Operating: I.card, Savings: I.piggy, Investment: I.trend, Super: I.leaf, Debt: I.owe };
const ACC_LABEL = { Operating: "Everyday", Savings: "Savings", Investment: "Investments", Super: "KiwiSaver", Debt: "Debt" };
/** Phase 13C.3 (D5): what kind of debt. null = plain "Other" (no kind stored). */
const DEBT_KINDS = [["mortgage", "Mortgage"], ["student", "Student loan"], ["card", "Credit card"], ["vehicleFinance", "Car loan"], [null, "Other"]];
const debtLabel = a => (DEBT_KINDS.find(([k]) => k && k === a.kind) || [null, ACC_LABEL[a.type]])[1];
const COL = { essentials: "#414cc5", fun: "#c0603c", emergency: "#4f6b7a", goals: "#a9720a", invest: "#1e7a72", personalGoals: "#8a5aa8" };

/* ---------- the frame every setup screen shares (also the create-household screen) ---------- */
export const NAMES = M.STEPS;
const stepBar = (s, done) => `<div class="su-steps" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= done ? "sd" : i === s ? "cur" : ""}"></i>`).join("")}</div>`;
const rail = (s, done) => `<aside class="su-rail" aria-label="Setup steps"><p class="su-rail-t">Set up your budget</p><ol>${NAMES.map((x, i) => {
  const k = i + 1, st = k <= done && k !== s ? "done" : k === s ? "cur" : "";
  return `<li class="${st}"${k === s ? ' aria-current="step"' : ""}><span class="n" aria-hidden="true">${st === "done" ? I.check : k}</span>${esc(x)}${st === "done" ? '<span class="sr-only"> (done)</span>' : ""}</li>`;
}).join("")}</ol></aside>`;
/** stage: 1–5 (6 = all done). back: show the back arrow. body/foot: the page and its footer. */
export function suFrame({ stage, done = 0, back = true, body, foot = "", cls = "" }) {
  const s = Math.min(stage, 5), label = stage <= 5 ? `Step ${s} of 5: ${NAMES[s - 1]}` : "Setup complete";
  return `<div class="su ${cls}" data-stage="${stage}">${rail(stage, done)}<div class="su-wrap">
    <div class="su-top">${back ? `<button class="su-back" type="button" data-sa="back" aria-label="Back to ${esc(NAMES[s - 2] || "the previous step")}">${I.back}</button>` : ""}${stage <= 5 ? `${stepBar(s, done)}<span class="su-count" aria-hidden="true">${s} of 5</span>` : ""}<span class="sr-only">${esc(label)}</span></div>
    <div class="su-body">${body}</div>${foot}</div></div>`;
}
export const suFoot = (label, { dis = false, sub = "", link = "", linkAct = "", type = "button", act = "next", subErr = false } = {}) =>
  `<div class="su-foot">${sub ? `<p class="su-sub${subErr ? " err" : ""}" id="suWhy" aria-live="polite">${esc(sub)}</p>` : `<p class="su-sub" id="suWhy" aria-live="polite" hidden></p>`}<button class="su-btn" type="${type}"${act ? ` data-sa="${act}"` : ""}${dis ? ` disabled aria-describedby="suWhy"` : ""}>${esc(label)}</button>${link ? `<button class="su-link" type="button" ${linkAct}>${esc(link)}</button>` : ""}</div>`;
export const suOpt = (name, value, title, blurb, icon, checked) => `<label class="su-opt"><input type="radio" name="${name}" value="${value}"${checked ? " checked" : ""}><span class="su-ic" aria-hidden="true">${icon}</span><span class="su-opt-t"><b>${title}</b><small>${blurb}</small></span><span class="su-radio" aria-hidden="true"></span></label>`;
export const suField = (label, inner, err = "", id = "", hint = "") => `<div class="su-field${err ? " bad" : ""}"><label${id ? ` for="${id}"` : ""}>${label}</label>${inner}${err ? `<p class="su-err" id="${id}e">${I.alert}<span>${esc(err)}</span></p>` : hint ? `<p class="su-hint">${hint}</p>` : ""}</div>`;
const errAttr = (err, id) => err ? ` aria-invalid="true" aria-describedby="${id}e"` : "";

/* ---------- state ---------- */
let D = null;          // the draft (model/setup.js)
let mode = "step";     // "step" | "resume" | "done" | "wait"
let tried = {};        // steps where Continue was pressed (their messages show from then on)
let sheet = null;      // the open editor: { kind: "bill"|"acc"|"alloc"|"src", ... }
let saving = false, saveErr = "", savedOffline = false, donePid = null, payer = null, shownStage = 0, opener = null;
/* Saved on this phone but not yet on the server: the household it belongs to. The setup draft is kept
   until the server confirms (setupSaved), so nothing is lost if the phone is closed or refreshed meanwhile. */
let pendingHH = null;
const today = () => app.today;
const todayY = () => ymd(app.today);
const view = () => freqToView((D.people[0] || {}).freq || "fortnightly");
const perView = annual => annual / perYear(view());
const vWord = () => WORDS[view()].noun;
const vShort = () => WORDS[view()].short;
const m2 = v => money(v, false);
const first = s => String(s || "").trim();
const nameOf = i => first(D.people[i] && D.people[i].name) || (i ? "Your partner" : "You");

function persist() { if (D && app.household && app.meId) { D.stage = D.stage || 1; saveDraft(app.meId, app.household.id, D); } }

/** Open setup for this household (its budget is empty and you can edit). */
export function startSetup() {
  sheet = null; saving = false; saveErr = ""; savedOffline = false; tried = {}; shownStage = 0; payer = null; pendingHH = null;
  const kept = app.household && app.meId ? loadDraft(app.meId, app.household.id) : null;
  if (kept) { D = kept; mode = D.done > 0 || D.stage > 1 ? "resume" : "step"; }
  else {
    const names = app.meId ? takeNames(app.meId) : null;
    const md = (app.session && app.session.user && app.session.user.user_metadata) || {};
    const me = (app.members.find(m => m.user_id === app.meId) || {}).display_name || md.name || (md.full_name || "").trim().split(/\s+/)[0] || "";
    if (names) { D = M.newDraft({ mode: names.mode, me: names.me || me, others: names.others }); D.stage = 2; D.done = 1; }
    else { D = M.newDraft({ mode: app.members.length > 1 ? "with" : null, me }); }
    mode = "step"; persist();
  }
  app.setup = { render: draw };
  document.body.classList.add("setting-up");
}
/** A viewer of a household whose budget isn't set up yet: a quiet "still setting up" page. */
export function startWaiting() { D = null; mode = "wait"; sheet = null; app.setup = { render: draw }; document.body.classList.add("setting-up"); }
export function endSetup() { app.setup = null; sheet = null; document.body.classList.remove("setting-up"); }
/** Kept for the warning about pre-13C device drafts (they're no longer resumed). */
export function hasLegacyAccountDraft(householdId) {
  try { return !!JSON.parse(sessionStorage.getItem(`mb-ob-accounts-${householdId}`) || "null")?.length; } catch (_) { return false; }
}

/* ---------- drawing ---------- */
function draw() {
  const el = $("#app"); if (!el) return;
  const stage = mode === "step" ? D.stage : mode;
  const moved = shownStage !== stage;
  // keep focus (and the cursor) on the same control across a redraw
  const a = document.activeElement, key = a && a.closest && a.closest(".su") ? (a.dataset.su || a.dataset.sh || a.dataset.sa && `sa:${a.dataset.sa}:${a.dataset.id || ""}`) : null;
  const sel = a && "selectionStart" in a ? (() => { try { return [a.selectionStart, a.selectionEnd]; } catch (_) { return null; } })() : null;
  const html = mode === "wait" ? waitHTML() : mode === "resume" ? resumeHTML() : mode === "done" ? doneHTML() : stepHTML();
  el.innerHTML = `<div class="ob im su-host"${moved && shownStage && !calm() ? " data-enter" : ""}>${html}${sheet ? sheetHTML() : ""}</div>`;
  shownStage = stage;
  if (sheet) { if (sheet.fresh) { sheet.fresh = false; const f = el.querySelector(".su-sheet [data-focus]") || el.querySelector(".su-sheet input, .su-sheet button"); if (f) f.focus(); } else restore(key, sel); return; }
  if (moved) { const h = $("#obTitle"); if (h) h.focus({ preventScroll: true }); const host = el.querySelector(".su-host"); if (host) host.scrollTop = 0; window.scrollTo({ top: 0 }); }
  else restore(key, sel);
}
function restore(key, sel) {
  if (!key) return;
  const q = key.startsWith("sa:") ? (() => { const [, sa, id] = key.split(":"); return `[data-sa="${sa}"]${id ? `[data-id="${CSS.escape(id)}"]` : ""}`; })() : `[data-su="${CSS.escape(key)}"], [data-sh="${CSS.escape(key)}"]`;
  const sel2 = `.su-host ${q.split(", ").join(", .su-host ")}`;
  const el = document.querySelector(sel2.split(", ").map(x => x + ":checked").join(", ")) || document.querySelector(sel2); if (!el) return;
  el.focus({ preventScroll: true });
  if (sel && "setSelectionRange" in el) try { el.setSelectionRange(sel[0], sel[1]); } catch (_) {}
}
const errsFor = s => tried[s] ? M.checkStep(D, s, todayY()) : {};

function stepHTML() {
  const s = D.stage, e = errsFor(s);
  const body = [null, step1, step2, step3, step4, step5][s](e);
  return suFrame({ stage: s, done: D.done, back: s > 1, body: body.html, foot: body.foot });
}

/* Step 1 (in the app, after "Back" from step 2): who it's for and first names. The household exists. */
function step1(e) {
  const P = D.people;
  return { html: `<h1 id="obTitle" tabindex="-1">Who is this budget for?</h1><p class="lead">You can invite people later.</p>
    <fieldset class="su-opts"><legend class="sr-only">Who is this budget for?</legend>
      ${suOpt("sumode", "solo", "Just me", "My own money and bills", ICONS.solo, D.mode === "solo")}
      ${suOpt("sumode", "with", "Me and someone else", "A partner, flatmate or family, with shared bills", ICONS.with, D.mode === "with")}</fieldset>
    ${e.mode ? `<p class="su-err">${I.alert}<span>${esc(e.mode)}</span></p>` : ""}
    ${D.mode ? `<p class="su-label">Who’s in it?</p>
      ${suField("Your first name", `<input class="su-input" id="suN0" type="text" data-su="name.0" value="${esc(P[0].name)}" maxlength="40" autocomplete="given-name"${errAttr(e["name.0"], "suN0")}>`, e["name.0"], "suN0")}
      ${D.mode === "with" ? suField("Their first name", `<input class="su-input" id="suN1" type="text" data-su="name.1" value="${esc((P[1] || {}).name || "")}" maxlength="40" autocomplete="off"${errAttr(e["name.1"], "suN1")}>`, e["name.1"], "suN1") : ""}
      <p class="su-hint">Household: <b>${esc(app.household ? app.household.name : "")}</b>. You can rename it any time in Household settings.</p>` : ""}`,
    foot: suFoot("Continue", { link: "Sign out", linkAct: 'data-auth="signout"' }) };
}

/* Step 2: pay. */
function step2(e) {
  const P = D.people, many = P.length > 1;
  const blocks = P.map((p, i) => {
    const off = i > 0 && p.later, id = `suP${i}`, nm = nameOf(i);
    return `<section class="su-pay" aria-label="${esc(many ? nm + "’s pay" : "Your pay")}">
      ${many ? `<p class="su-label">${esc(nm)}</p>` : ""}
      ${off ? "" : `${suField(many ? `Take-home pay` : "Amount", `<div class="su-money big"><span aria-hidden="true">$</span><input class="su-input" id="${id}" type="text" inputmode="decimal" autocomplete="off" data-su="pay.${i}" value="${blank(p.pay) ? "" : esc(fmt(p.pay))}" placeholder="0"${errAttr(e[`pay.${i}`], id)}></div>`, e[`pay.${i}`], id)}
      <fieldset class="su-field"><legend>How often</legend><div class="su-seg" role="radiogroup">${M.FREQS.map(f => `<label><input type="radio" name="sufreq${i}" value="${f}" data-su="freq.${i}"${p.freq === f ? " checked" : ""}><span>${esc(WORDS[freqToView(f)].adj)}</span></label>`).join("")}</div></fieldset>
      ${suField("Last payday", `<div class="su-date">${I.cal}<input class="su-input" id="${id}d" type="date" data-su="payday.${i}" value="${esc(p.payday)}" max="${todayY()}"${errAttr(e[`payday.${i}`], id + "d")}></div>`, e[`payday.${i}`], id + "d")}
      <div class="su-nx" id="suNx${i}" aria-live="polite">${nextNote(i, e)}</div>`}
      ${i > 0 ? `<label class="su-check"><input type="checkbox" data-su="later.${i}"${p.later ? " checked" : ""}><span class="su-box" aria-hidden="true">${I.check}</span><span>${esc(nm)} will add their pay when they join</span></label>` : ""}
    </section>`;
  }).join("");
  return { html: `<h1 id="obTitle" tabindex="-1">${many ? "Your pay" : "Your take-home pay"}</h1><p class="lead">What lands in ${many ? "each" : "your"} bank account, after tax.</p>${blocks}`,
    foot: suFoot("Continue") };
}

/** "Next payday: Thursday 10 December", once pay and a real last payday are in (the app's own payday rules). */
function nextNote(i, e = {}) {
  const p = D.people[i]; if (!p || e[`payday.${i}`] || !(n(p.pay) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(p.payday || "") || p.payday > todayY()) return "";
  const nx = nextPayday(p.payday, p.freq, today());
  return nx ? `<p class="su-note">${I.cal}<span>Next payday: <b>${esc(longDate(nx))}</b></span></p>` : "";
}
/* Step 3: bills. Chips open the amount editor; nothing counts until it has an amount. */
const CHIPS = ["rent", "mortgage", "groceries", "power", "internet", "mobile", "carins", "contents", "rego", "fuel", "streaming", "gym"];
let moreChips = false;
function step3(e) {
  const shared = D.mode === "with", B = D.bills, tot = M.billsPerYear(D);
  const has = k => B.some(b => b.key === k);
  const chip = it => `<button type="button" class="su-chip${has(it.key) ? " on" : ""}" data-sa="chip" data-id="${it.key}" aria-pressed="${has(it.key)}">${itemIcon(it.icon) || ""}${esc(it.key === "mortgage" ? "Mortgage" : it.name)}</button>`;
  const shown = moreChips ? SUGGESTED : CHIPS.map(byKey).filter(Boolean);
  const rows = B.map(b => {
    const it = byKey(b.key), bad = e[`bill.${b.id}`] || e[`billname.${b.id}`];
    return `<li class="su-row${bad ? " bad" : ""}"><button type="button" class="su-row-main" data-sa="bill" data-id="${b.id}" aria-label="Edit ${esc(b.name || "bill")}">
      <span class="su-ic" aria-hidden="true">${(it && itemIcon(it.icon)) || I.bill}</span>
      <span class="t"><b>${esc(b.name || "Unnamed bill")}</b><small>${n(b.amount) > 0 ? `${m2(b.amount)} a ${esc(b.period.toLowerCase())}` : `<span class="warn-t">${esc(bad || "Needs an amount")}</span>`}</small></span>
      <span class="v">${n(b.amount) > 0 ? `${m2(perView(M.billPerYear(b)))}<small>a ${vWord()}</small>` : ""}</span></button>
      <button type="button" class="su-x" data-sa="rmbill" data-id="${b.id}" aria-label="Remove ${esc(b.name || "this bill")}">${I.x}</button></li>`;
  }).join("");
  const count = B.filter(b => n(b.amount) > 0).length;
  const label = count ? `Continue with ${count} ${count === 1 ? "bill" : "bills"}` : D.noBills ? "Continue with no bills" : "Continue";
  return { html: `<h1 id="obTitle" tabindex="-1">${shared ? "Your shared bills" : "Your regular bills"}</h1>
    <p class="lead">${shared ? "Bills you pay together, like rent, power and groceries. Leave out personal bills: those come out of each person’s own spending money." : "Things you pay every week, month or year. Add what you know: amounts can be rough."}</p>
    <div class="su-chips" role="group" aria-label="Common bills">${shown.map(chip).join("")}
      <button type="button" class="su-chip plus" data-sa="chip" data-id="">${I.plus}Something else</button>
      <button type="button" class="su-chip ghost" data-sa="more" aria-expanded="${moreChips}">${moreChips ? "Fewer" : "More"}</button></div>
    ${rows ? `<ul class="su-list">${rows}</ul>` : ""}
    ${B.length ? "" : `<label class="su-check su-none${e.bills ? " bad" : ""}"><input type="checkbox" data-su="noBills"${D.noBills ? " checked" : ""}><span class="su-box" aria-hidden="true">${I.check}</span><span>${shared ? "We don’t have any shared bills right now" : "I don’t have any regular bills right now"}<small>For example, living at home with costs covered.</small></span></label>`}
    ${e.bills ? `<p class="su-err">${I.alert}<span>${esc(e.bills)}</span></p>` : ""}
    <div class="su-total"><span>${shared ? "Planned shared bills" : "Planned bills"}</span><b>${m2(perView(tot))}<small> ${vShort()}</small></b></div>
    <p class="su-hint">Bills are planned costs, not payments we’ve seen. Nothing is linked to your bank.</p>`,
    foot: suFoot(label) };
}

/* Step 4: accounts, three sections. */
const SECTIONS = [
  ["bank", "Everyday and savings", "I don’t have a bank account", "Add an account"],
  ["invest", "KiwiSaver and investments", "I don’t have any", "Add KiwiSaver or an investment"],
  ["debts", "Debts", "I don’t owe anything", "Add a loan or card"],
];
function step4(e) {
  const secs = SECTIONS.map(([k, title, none, add]) => {
    const L = D.accounts.filter(a => M.SECTION_TYPES[k].includes(a.type));
    const ok = L.length && !L.some(a => e[`acc.${a.id}`]) ? `${I.check}${L.length} added` : !L.length && D.none[k] ? `${I.check}Reviewed` : "";
    const rows = L.map(a => {
      const own = D.mode === "with" ? (a.owner ? nameOf(D.people.findIndex(p => p.id === a.owner)) : "Shared") : "";
      const src = D.people.some(p => p.src && p.src.nw === a.id) ? " · pay goes in here" : "";
      return `<li class="su-row${e[`acc.${a.id}`] ? " bad" : ""}"><button type="button" class="su-row-main" data-sa="acc" data-id="${a.id}" aria-label="Edit ${esc(a.name)}">
        <span class="su-ic${a.type === "Debt" ? " owe" : ""}" aria-hidden="true">${ACC_ICON[a.type]}</span>
        <span class="t"><b>${esc(a.name)}</b><small>${esc(a.type === "Debt" ? debtLabel(a) : ACC_LABEL[a.type])}${a.kind === "mortgage" && !blank(a.home) ? ` · home ${m2(a.home)} (est.)` : ""}${own ? ` · ${esc(own)}` : ""}${src}${e[`acc.${a.id}`] ? ` · <span class="warn-t">${esc(e[`acc.${a.id}`])}</span>` : ""}</small></span>
        <span class="v${blank(a.balance) ? " miss" : ""}">${blank(a.balance) ? "Balance not added" : m2(a.balance)}${a.type === "Debt" && !blank(a.balance) ? "<small>owed</small>" : ""}</span></button></li>`;
    }).join("");
    return `<section class="su-sec" aria-labelledby="suSec${k}"><div class="su-sh"><h2 id="suSec${k}">${title}</h2>${ok ? `<span class="ok">${ok}</span>` : ""}</div>
      <ul class="su-list">${rows}<li><button type="button" class="su-add" data-sa="acc-add" data-id="${k}">${I.plus}${L.length ? "Add another" : add}</button></li></ul>
      ${L.length ? "" : `<label class="su-check su-none${e[`sec.${k}`] ? " bad" : ""}"><input type="checkbox" data-su="none.${k}"${D.none[k] ? " checked" : ""}><span class="su-box" aria-hidden="true">${I.check}</span><span>${none}</span></label>`}
      ${e[`sec.${k}`] ? `<p class="su-err">${I.alert}<span>${esc(e[`sec.${k}`])}</span></p>` : ""}</section>`;
  }).join("");
  return { html: `<h1 id="obTitle" tabindex="-1">Your accounts</h1><p class="lead">Your real bank accounts and debts: where your money actually lives. Your plan (next step) decides where pay goes.</p>
    <p class="su-note">${I.info}<span>No logins or account numbers. Balances are optional.</span></p>${secs}`,
    foot: suFoot("Continue") };
}

/* Step 5: the plan. */
const bucketOf = id => id === "js" ? "essentials" : id === "ef" ? "emergency" : id === "jg" ? "goals" : id === "ji" ? "invest" : id.startsWith("fun-") ? "fun" : id.startsWith("personalGoals-") ? "personalGoals" : null;
function step5() {
  const R = M.planCheck(D, todayY(), today()), S = R.S, C = R.C, pct = M.currentPct(D);
  const payers = M.payers(D).filter(p => n(p.pay) > 0), many = payers.length > 1;
  if (!payer || !payers.some(p => p.id === payer)) payer = payers[0] && payers[0].id;
  const inc = perView(C.incTotal), bills = perView(M.billsPerYear(D)), planned = perView(C.tot.t), left = inc - planned;
  const P0 = payers.find(p => p.id === payer) || payers[0];
  const nx = P0 && P0.payday ? nextPayday(P0.payday, P0.freq, today()) : null;
  const allocs = S.accounts.filter(a => Object.values(a.split || {}).some(v => n(v) > 0));
  const amt = a => perView((C.rows.find(r => r.id === a.id) || {}).t || 0);
  const over = R.items.some(x => x.id === "billsover");
  const later = D.people.filter((p, i) => i > 0 && p.later).map(p => first(p.name));
  const hero = `<div class="su-hero"><small>${many ? `Together you get, a ${vWord()}` : `Every ${vWord()} you get`}</small><div class="n">${m2(inc)}</div>
    ${nx && !many ? `<small>Next payday ${esc(longDate(nx))}</small>` : ""}
    ${over ? "" : `<div class="su-bar" aria-hidden="true">${allocs.map(a => `<span style="flex:${Math.max(0.001, amt(a))};background:${COL[bucketOf(a.id)] || "#888"}"></span>`).join("")}</div>`}
    <div class="su-split"><div><small>Bills</small><b>${m2(bills)}</b></div><div><small>Planned</small><b>${m2(over ? bills : planned)}</b></div>
      ${over ? `<div class="bad"><small>Over by</small><b>${m2(bills - inc)}</b></div>` : `<div class="${left < -0.004 ? "bad" : ""}"><small>${left < -0.004 ? "Over by" : "Left"}</small><b>${m2(Math.abs(left))}</b></div>`}</div></div>
    ${later.length ? `<p class="su-hint">This plan uses the pay entered so far. ${esc(later.join(" and "))} can add theirs after joining, and the same plan will cover it.</p>` : ""}`;
  if (over) {
    return { html: `<h1 id="obTitle" tabindex="-1">Your payday plan</h1><p class="lead">Your bills are more than your pay.</p>${hero}
      <p class="su-warn">${I.alert}<span>Your plan can’t be ready until it fits your pay. Check your bill amounts, or check the pay you entered.</span></p>
      <ul class="su-list"><li class="su-row"><button type="button" class="su-row-main" data-sa="goto" data-id="3"><span class="su-ic" aria-hidden="true">${I.bill}</span><span class="t"><b>Review my bills</b><small>${D.bills.length} ${D.bills.length === 1 ? "bill" : "bills"} · ${m2(bills)} a ${vWord()}</small></span><span class="edit">Edit</span></button></li>
      <li class="su-row"><button type="button" class="su-row-main" data-sa="goto" data-id="2"><span class="su-ic" aria-hidden="true">${I.card}</span><span class="t"><b>Review my pay</b><small>${payers.map(p => `${m2(n(p.pay))} ${esc(p.freq)}`).join(" + ")}</small></span><span class="edit">Edit</span></button></li></ul>`,
      foot: suFoot("Confirm my plan", { dis: true, sub: `Over-planned by ${m2(bills - inc)} a ${vWord()}`, subErr: true, act: "confirm" }) };
  }
  const helpFor = a => {
    const k = bucketOf(a.id);
    if (k === "essentials") return bills > 0 ? (amt(a) + 0.005 >= bills ? `Covers your ${m2(bills)} of bills` : `<span class="warn-t">${m2(bills - amt(a))} short of your bills</span>`) : "No regular bills entered";
    return { fun: "Yours to spend", emergency: "A safety net for surprises", goals: "Things you’re saving for", invest: "Long-term growth", personalGoals: "Your own savings goals" }[k] || "";
  };
  const whereFor = a => {
    const d = a.dest, src = (S.people.find(p => p.id === payer) || {}).src;
    if (!d) return `<span class="warn-t">Choose where it goes</span>`;
    const nm = d.nw ? ((S.nw.accounts.find(x => x.id === d.nw) || {}).name || "") : d.label;
    return src && JSON.stringify(src) === JSON.stringify(d) ? `Stays in ${esc(nm)}` : `Goes to ${esc(nm)}`;
  };
  const list = allocs.map(a => `<li class="su-row"><button type="button" class="su-row-main" data-sa="alloc" data-id="${a.id}" aria-label="Change ${esc(a.name)}">
    <span class="su-dot" style="background:${COL[bucketOf(a.id)] || "#888"}" aria-hidden="true"></span>
    <span class="t"><b>${esc(a.name)} <span class="su-tag">${fmt(n(pct[bucketOf(a.id)]))}%</span></b><small>${helpFor(a)}</small><small class="where">${whereFor(a)}</small></span>
    <span class="v">${m2(amt(a))}<small>a ${vWord()}</small></span></button></li>`).join("");
  // On payday: the Payday Playbook's own instructions for one person
  const Pp = payer ? M.instructions(S, payer, today()) : null, sp = S.people.find(p => p.id === payer) || {};
  const srcName = sp.src ? (sp.src.nw ? ((S.nw.accounts.find(x => x.id === sp.src.nw) || {}).name || "") : sp.src.label) : "";
  const steps = Pp ? Pp.groups.map(g => g.kind === "aside"
    ? `<li class="su-row"><button type="button" class="su-row-main" data-sa="alloc" data-id="${g.parts[0].id}"><span class="su-ic warn" aria-hidden="true">${I.alert}</span><span class="t"><b>${esc(g.name)}</b><small>Where should this go?</small></span><span class="v">${m2(g.cents / 100)}<small class="edit">Choose</small></span></button></li>`
    : `<li class="su-row"><div class="su-row-main"><span class="su-ic" aria-hidden="true">${g.kind === "keep" ? I.stay : I.move}</span><span class="t"><b>${g.kind === "keep" ? `Keep in ${esc(g.name)}` : `Transfer to ${esc(g.name)}`}</b><small>${esc(g.parts.map(x => x.name).join(" + "))}</small></span><span class="v">${m2(g.cents / 100)}</span></div></li>`).join("") : "";
  const why = R.ready ? "" : R.reason;
  return { html: `<h1 id="obTitle" tabindex="-1">Your payday plan</h1><p class="lead">A starting plan built around your bills. Tap any part to change it or choose where it goes.</p>${hero}
    <section class="su-sec" aria-labelledby="suPlanH"><div class="su-sh"><h2 id="suPlanH">Your plan</h2><span class="ok${Math.round(M.planTotal(pct) * 100) === 10000 ? "" : " warn-t"}">${fmt(M.planTotal(pct))}% of pay</span></div><ul class="su-list">${list}</ul></section>
    <section class="su-sec" aria-labelledby="suDayH"><div class="su-sh"><h2 id="suDayH">On payday</h2></div>
      ${many ? `<div class="su-seg sm" role="radiogroup" aria-label="Whose payday">${payers.map(p => `<label><input type="radio" name="supayer" value="${p.id}" data-su="payer"${p.id === payer ? " checked" : ""}><span>${esc(first(p.name))}</span></label>`).join("")}</div>` : ""}
      <ul class="su-list"><li class="su-row"><button type="button" class="su-row-main" data-sa="src" data-id="${payer || ""}"><span class="su-ic${srcName ? "" : " warn"}" aria-hidden="true">${srcName ? I.card : I.alert}</span><span class="t"><b>${many ? `${esc(first(sp.name))}’s pay goes into` : "Your pay goes into"}</b><small>${srcName ? esc(srcName) : "Where does your pay land?"}</small></span><span class="edit">${srcName ? "Change" : "Choose"}</span></button></li>${steps}</ul>
      ${nx ? `<p class="su-hint">${many ? `${esc(first(sp.name))}’s next payday` : "Next payday"}: ${esc(longDate(nx))}. These are plans, not account balances: you make the transfers in your bank.</p>` : ""}</section>
    ${saveErr ? `<p class="su-warn" role="alert">${I.alert}<span>${esc(saveErr)}</span></p>` : ""}`,
    foot: suFoot(saving ? "Saving your plan…" : saveErr ? "Try again" : "Confirm my plan", { dis: saving || !R.ready, sub: why, subErr: !!why, act: "confirm" }) };
}

/* ---------- other screens ---------- */
function resumeHTML() {
  const st = [["Your budget", D.mode === "solo" ? "Just me" : D.mode === "with" ? "Me and someone else" : ""],
    ["Your income", D.people.filter(p => n(p.pay) > 0).map(p => first(p.name)).join(" and ")],
    ["Your bills", D.bills.length ? `${D.bills.length} added so far` : D.noBills ? "None" : ""],
    ["Your accounts", D.accounts.length ? `${D.accounts.length} added so far` : ""]];
  return suFrame({ stage: D.stage, done: D.done, back: false,
    body: `<h1 id="obTitle" tabindex="-1">Welcome back${first(D.people[0].name) ? `, ${esc(first(D.people[0].name))}` : ""}</h1><p class="lead">Your setup is saved on this device. Pick up where you left off.</p>
      <ul class="su-list">${st.slice(0, Math.max(1, D.done)).map(([t, s]) => `<li class="su-row"><div class="su-row-main"><span class="su-ic" aria-hidden="true">${I.check}</span><span class="t"><b>${t}</b>${s ? `<small>${esc(s)}</small>` : ""}</span></div></li>`).join("")}</ul>`,
    foot: suFoot("Continue setup", { act: "resume", link: "Start again", linkAct: 'data-sa="restart"' }) });
}
function doneHTML() {
  const S = app.state, P = donePid ? M.instructions(S, donePid, today()) : null;
  const rows = P ? P.groups.map(g => `<li class="su-row"><div class="su-row-main"><span class="su-ic" aria-hidden="true">${g.kind === "keep" ? I.stay : I.move}</span><span class="t"><b>${g.kind === "keep" ? `Keep in ${esc(g.name)}` : g.kind === "move" ? `Transfer to ${esc(g.name)}` : esc(g.name)}</b><small>${esc(g.parts.map(x => x.name).join(" + "))}</small></span><span class="v">${m2(g.cents / 100)}</span></div></li>`).join("") : "";
  return suFrame({ stage: 6, done: 5, back: false, cls: "su-done",
    body: `<div class="su-done-top"><div class="su-tick${savedOffline ? " soft" : ""}" aria-hidden="true">${savedOffline ? I.cal : I.check}</div>
      <h1 id="obTitle" tabindex="-1">${savedOffline ? "Your plan is on this phone" : "You’re ready for payday"}</h1>
      <p class="lead">${savedOffline ? "It hasn’t reached your household yet: it’ll send by itself when you’re back online. Keep Moni Money open, or open it again once you’re connected. You don’t need to set it up again." : "Your plan is saved."}${P && P.date ? ` Here’s what to do on ${esc(longDate(new Date(P.date + "T00:00")))}.` : ""}</p></div>
      ${rows ? `<ul class="su-list">${rows}</ul>` : ""}`,
    foot: suFoot("Open my Payday Playbook", { act: "playbook", link: "Go to Home", linkAct: 'data-sa="home"' }) });
}
function waitHTML() {
  const owner = (app.members || []).find(m => m.role === "owner" && m.user_id !== app.meId);
  return `<div class="su su-solo"><div class="su-wrap"><div class="su-body su-wait">
    <div class="su-tick soft" aria-hidden="true">${ICONS.with}</div>
    <h1 id="obTitle" tabindex="-1">${owner && owner.display_name ? `${esc(owner.display_name)} is still setting up this budget` : "This budget is still being set up"}</h1>
    <p class="lead">You can view it once it’s ready. There’s nothing for you to do yet.</p></div>
    ${suFoot("Check again", { act: "", type: "button", link: "Sign out", linkAct: 'data-auth="signout"' }).replace('class="su-btn"', 'class="su-btn" data-auth="recheck"')}</div></div>`;
}

/* ---------- the editors (a small sheet, kept inside setup) ---------- */
function sheetHTML() {
  const s = sheet, f = s.f, bad = s.err || {};
  let title = "", inner = "", act = "";
  if (s.kind === "bill") {
    title = s.id ? "Edit bill" : (f.name || "Add a bill");
    const amt = n(num(f.amount)), conv = amt > 0 && BILL_PERIODS.includes(f.period) ? `That’s <b>${m2(perView(amt * perYear(f.period)))} a ${vWord()}</b> to put aside.` : "&nbsp;";
    inner = `${suField("Name", `<input class="su-input" id="shN" type="text" data-sh="name" value="${esc(f.name)}" maxlength="60" autocomplete="off"${f.name ? "" : " data-focus"}${errAttr(bad.name, "shN")}>`, bad.name, "shN")}
      ${suField("Amount", `<div class="su-money big"><span aria-hidden="true">$</span><input class="su-input" id="shA" type="text" inputmode="decimal" data-sh="amount" value="${esc(f.amount)}" placeholder="0" autocomplete="off"${f.name ? " data-focus" : ""}${errAttr(bad.amount, "shA")}></div>`, bad.amount, "shA")}
      <fieldset class="su-field"><legend>How often</legend><div class="su-seg" role="radiogroup">${BILL_PERIODS.map(p => `<label><input type="radio" name="shper" value="${p}" data-sh="period"${f.period === p ? " checked" : ""}><span>${p}</span></label>`).join("")}</div></fieldset>
      <p class="su-conv" aria-live="polite">${conv}</p>
      ${f.key === "mortgage" || /mortgage/i.test(f.name) ? `<p class="su-note">${I.info}<span>Just the repayments you make. What you still owe on the mortgage goes in Debts, on the next step.</span></p>` : ""}`;
    act = s.id ? "Save" : "Add";
  }
  if (s.kind === "acc") {
    const types = M.SECTION_TYPES[s.sec];
    title = s.id ? "Edit account" : s.sec === "debts" ? "Add a debt" : "Add an account";
    const kinds = s.sec === "debts" ? `<fieldset class="su-field"><legend>What kind?</legend><div class="su-chips">${DEBT_KINDS.map(([k, l]) => `<label class="su-chip${(f.kind || null) === k ? " on" : ""}"><input type="radio" name="shkind" value="${k || ""}" data-sh="kind"${(f.kind || null) === k ? " checked" : ""}>${l}</label>`).join("")}</div></fieldset>` : "";
    inner = `${kinds}${types.length > 1 ? `<fieldset class="su-field"><legend>What kind</legend><div class="su-chips">${types.map(t => `<label class="su-chip${f.type === t ? " on" : ""}"><input type="radio" name="shtype" value="${t}" data-sh="type"${f.type === t ? " checked" : ""}>${ACC_ICON[t]}${ACC_LABEL[t]}</label>`).join("")}</div></fieldset>` : ""}
      ${suField("Name", `<input class="su-input" id="shN" type="text" data-sh="name" value="${esc(f.name)}" maxlength="60" autocomplete="off" placeholder="${s.sec === "debts" ? "e.g. Credit card" : s.sec === "invest" ? "e.g. KiwiSaver" : "e.g. Everyday"}" data-focus${errAttr(bad.name, "shN")}>`, bad.name, "shN")}
      ${suField(`${f.type === "Debt" ? "Amount owed" : "Balance"} <small>(optional)</small>`, `<div class="su-money"><span aria-hidden="true">$</span><input class="su-input" id="shB" type="text" inputmode="decimal" data-sh="balance" value="${esc(f.balance)}" placeholder="Leave blank if you’re not sure" autocomplete="off"${errAttr(bad.balance, "shB")}></div>`, bad.balance, "shB")}
      ${D.mode === "with" ? `<fieldset class="su-field"><legend>Whose is it?</legend><div class="su-seg">${D.people.map(p => `<label><input type="radio" name="showner" value="${p.id}" data-sh="owner"${f.owner === p.id ? " checked" : ""}><span>${esc(first(p.name) || "Them")}</span></label>`).join("")}<label><input type="radio" name="showner" value="" data-sh="owner"${!f.owner ? " checked" : ""}><span>Shared</span></label></div></fieldset>` : ""}
      ${f.kind === "mortgage" ? `${suField("Your home’s estimated value <small>(optional)</small>", `<div class="su-money"><span aria-hidden="true">$</span><input class="su-input" id="shH" type="text" inputmode="decimal" data-sh="home" value="${esc(f.home ?? "")}" placeholder="Leave blank to skip" autocomplete="off"${errAttr(bad.home, "shH")}></div>`, bad.home, "shH")}
        <p class="su-hint">We’ll add your home as an estimate, linked to this mortgage, so you can see your equity. You can change it later.</p>` : ""}
      ${f.type === "Super" ? `<p class="su-hint">KiwiSaver comes out of your pay before it reaches you, so it isn’t part of your payday plan.</p>` : ""}`;
    act = s.id ? "Save" : "Add account";
  }
  if (s.kind === "alloc") {
    const k = bucketOf(s.id), S = M.buildFromDraft(D, today()), a = S.accounts.find(x => x.id === s.id) || {};
    title = a.name || "This part";
    const inc = perView(M.incomePerYear(D)), p = n(num(f.pct));
    inner = `<div class="su-field"><span class="lbl">Share of pay</span><div class="su-step">
        <button type="button" class="su-stepb" data-sa="pct-" aria-label="1% less">−</button>
        <label class="su-money"><input class="su-input" type="text" inputmode="decimal" data-sh="pct" value="${esc(f.pct)}" aria-label="Percent of pay"><span aria-hidden="true">%</span></label>
        <button type="button" class="su-stepb" data-sa="pct+" aria-label="1% more">+</button></div>
        <p class="su-conv" aria-live="polite">${inc > 0 ? `<b>${m2(inc * p / 100)} a ${vWord()}</b>${D.mode === "with" ? " in total. Everyone puts in the same share of their own pay." : ""}` : ""}${k === "essentials" && M.billsPerYear(D) > 0 ? ` Your bills are ${m2(perView(M.billsPerYear(D)))}.` : ""}</p></div>
      ${destPicker(f.dest, "dest", a.owner || null)}`;
    act = "Done";
  }
  if (s.kind === "src") {
    const p = D.people.find(x => x.id === s.id) || {};
    title = M.payers(D).length > 1 ? `Where ${first(p.name)}’s pay goes in` : "Where your pay goes in";
    inner = `<p class="su-hint">The account your pay lands in. Anything that stays there is shown as “Keep”.</p>${destPicker(f.dest, "dest", p.id, true)}`;
    act = "Done";
  }
  return `<div class="su-scrim" data-sa="sheet-x"></div><div class="su-sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><div class="su-grab" aria-hidden="true"></div>
    <div class="su-sheet-h"><h2 id="shT">${esc(title)}</h2><button type="button" class="su-x" data-sa="sheet-x" aria-label="Close">${I.x}</button></div>
    ${inner}
    <div class="su-sheet-acts">${s.id && (s.kind === "bill" || s.kind === "acc") ? `<button type="button" class="su-link danger" data-sa="sheet-rm">Remove</button>` : ""}<button type="button" class="su-btn" data-sa="sheet-ok">${act}</button></div></div>`;
}
/** Real accounts that can hold money, or a place named in words. Never an invented account. */
function destPicker(d, key, owner, isSrc = false) {
  const accs = D.accounts.filter(a => DEST_TYPES.includes(a.type) && (!isSrc || a.type !== "Investment"));
  const cur = d ? (d.nw ? "nw:" + d.nw : "label") : "";
  const ownTag = a => D.mode === "with" ? ` (${a.owner ? first((D.people.find(p => p.id === a.owner) || {}).name) || "theirs" : "shared"})` : "";
  return `<div class="su-field"><label for="shDest">${isSrc ? "Account" : "Where it goes"}</label><select class="su-input" id="shDest" data-sh="${key}">
      <option value=""${cur ? "" : " selected"}>Choose…</option>
      ${accs.map(a => `<option value="nw:${a.id}"${cur === "nw:" + a.id ? " selected" : ""}>${esc(a.name + ownTag(a))}</option>`).join("")}
      <option value="label"${cur === "label" ? " selected" : ""}>Somewhere else…</option></select>
    ${cur === "label" ? `<input class="su-input" type="text" data-sh="label" value="${esc(d.label || "")}" maxlength="60" placeholder="e.g. Kiwibank savings" aria-label="Name the place" style="margin-top:8px">` : ""}
    ${accs.length ? "" : `<p class="su-hint">No accounts added. Name the place in words, or go back to add the account.</p>`}</div>`;
}

/* ---------- helpers ---------- */
const fmt = v => { const x = Math.round(n(v) * 100) / 100; return x.toLocaleString("en-NZ", { maximumFractionDigits: 2 }); };
const num = v => { const c = String(v ?? "").replace(/[,$%\s]/g, ""); return c === "" || isNaN(Number(c)) ? null : Number(c); };
const DATE = new Intl.DateTimeFormat("en-NZ", { weekday: "long", day: "numeric", month: "long" });
const longDate = d => DATE.format(d); // the same as the Payday Playbook
function go(stage) { D.stage = Math.max(1, Math.min(5, stage)); persist(); draw(); }
function openSheet(s) { opener = document.activeElement; sheet = { ...s, fresh: true, err: {} }; draw(); }
function closeSheet() { sheet = null; draw(); if (opener && opener.isConnected) opener.focus(); else { const o = opener && opener.dataset && opener.dataset.id && document.querySelector(`.su-host [data-id="${CSS.escape(opener.dataset.id)}"]`); if (o) o.focus(); } opener = null; }

/** Continue: show what's missing (and put the cursor on it), or move on. */
function next() {
  const s = D.stage; tried[s] = true;
  const e = M.checkStep(D, s, todayY()), bad = Object.keys(e);
  if (bad.length) {
    draw();
    const el = document.querySelector('.su-host [aria-invalid="true"], .su-host .su-none.bad input, .su-host .su-row.bad button');
    if (el) el.focus(); else { const w = $("#suWhy"); if (w) { w.hidden = false; w.textContent = e[bad[0]]; } }
    return;
  }
  if (s === 1 && D.mode === "solo") D.people = D.people.slice(0, 1);
  if (s === 3 && D.bills.length) D.noBills = false;
  if (s === 4) { M.suggestPlaces(D, today()); }
  D.done = Math.max(D.done, s);
  go(s + 1);
}

/* ---------- saving: one save, only "ready" once it's really saved ---------- */
async function confirmPlan() {
  if (saving) return;
  const R = M.planCheck(D, todayY(), today()); if (!R.ready) { draw(); return; }
  // the right person, the right household, allowed to change it, still open
  const hh = app.household, store = app.store;
  if (!hh || !app.meId || !app.canWrite || !store || !store.isActive() || !["owner", "editor"].includes(app.role)) { saveErr = "You can’t save this budget right now. Check you’re still signed in to the right household."; draw(); return; }
  const server = store.serverCopy();
  const ours = server && server.people && D.people.every(p => p.id in server.people);
  if (server && server.version && server.people && Object.keys(server.people).length && !ours) {
    // someone else in the household finished first: theirs is kept and opened
    clearDraft(app.meId, hh.id); endSetup();
    toast("Someone in your household has already set up this budget, so we’ve opened theirs.");
    app.reloadHouseholds(hh.id); return;
  }
  saving = true; saveErr = ""; draw();
  holdUndoForSetup(); // the plan becomes the budget's starting point, not something Undo can take back
  app.state = M.buildFromDraft(D, today()); // same ids every time: a retry can't add anything twice
  app.hasData = true;
  changed({ full: false });
  await store.flushNow();
  if (!store.isActive() || app.store !== store) return;
  saving = false;
  if (app.saveStatus === "saved" || app.saveStatus === "offline") {
    savedOffline = app.saveStatus === "offline";
    if (savedOffline) pendingHH = hh.id; // queued on this phone: keep the draft until the server has it
    else clearDraft(app.meId, hh.id);
    donePid = (M.payers(D).find(p => n(p.pay) > 0) || {}).id || null;
    mode = "done"; draw(); feedback("success");
    // you're the first person in the plan: say so once (the same link "Yes, this is me" makes)
    if (!savedOffline) linkMe(store, D.people[0].id);
    return;
  }
  saveErr = "We couldn’t save your plan yet. It’s still here: check your connection and try again.";
  draw();
}
/** You're the first person in the plan: say so once (the same link "Yes, this is me" makes). */
function linkMe(store, pid) {
  store.householdRpc("link_budget_person", { p_person: pid }).then(r => { if (r && !r.error && app.members) { const me = app.members.find(m => m.user_id === app.meId); if (me) me.person_id = pid; } }).catch(() => {});
}
/** The server has confirmed a save for this household (auth.js calls this on every "saved"). A plan that
    was only on this phone is now really saved: drop the setup draft and say so if the screen is still up. */
export function setupSaved(householdId) {
  if (!pendingHH || pendingHH !== householdId || !app.meId || !app.store) return;
  const server = app.store.serverCopy();
  if (!server || !server.people || !Object.keys(server.people).length) return; // not ours yet
  clearDraft(app.meId, householdId);
  const pid = D && D.people[0] && D.people[0].id;
  if (pid && pid in server.people) linkMe(app.store, pid);
  pendingHH = null; savedOffline = false;
  if (app.setup && mode === "done") draw();
}
function leave(to, playbook) {
  if (to === "home") markTour("budget", "offered");
  endSetup(); D = null; mode = "step";
  app.tab = to; history.replaceState(null, "", "#" + TAB_HASH[to]);
  app.render(); window.scrollTo({ top: 0 });
  if (playbook && donePid) import("./payday.js").then(m => m.openPayday({ pid: donePid }));
}

/* ---------- reading what's typed ---------- */
function setField(key, el) {
  const [k, i] = key.split("."), v = el.type === "checkbox" ? el.checked : el.value;
  if (k === "name") { while (D.people.length <= +i) D.people.push(M.person("")); D.people[+i].name = v.slice(0, 40); }
  else if (k === "pay") D.people[+i].pay = num(v);
  else if (k === "freq") D.people[+i].freq = v;
  else if (k === "payday") D.people[+i].payday = v;
  else if (k === "later") D.people[+i].later = v;
  else if (k === "noBills") D.noBills = v;
  else if (k === "none") D.none[i] = v;
  else if (k === "payer") payer = v;
  persist();
}
function readSheet(key, el) {
  const f = sheet.f, v = el.value;
  if (key === "dest") { f.dest = v === "" ? null : v === "label" ? { label: (f.dest && f.dest.label) || "" } : { nw: v.slice(3) }; return true; }
  if (key === "label") { f.dest = { label: v }; return false; }
  if (key === "period" || key === "type" || key === "owner") { f[key] = v; return true; }
  if (key === "kind") { // a kind also names an unnamed debt ("Credit card"), which you can change
    const was = (DEBT_KINDS.find(([k]) => k && k === f.kind) || [])[1];
    f.kind = v || null; const l = (DEBT_KINDS.find(([k]) => k && k === f.kind) || [])[1];
    if (l && (!first(f.name) || f.name === was)) f.name = l;
    if (f.kind !== "mortgage") f.home = "";
    return true;
  }
  f[key] = v; return key === "amount" || key === "pct" ? "conv" : false;
}
function sheetOk() {
  const s = sheet, f = s.f;
  if (s.kind === "bill") {
    const amount = num(f.amount), err = {};
    if (!first(f.name)) err.name = "Give it a name";
    if (!(amount > 0)) err.amount = "Enter an amount above $0";
    if (Object.keys(err).length) { s.err = err; draw(); const x = document.querySelector('.su-sheet [aria-invalid="true"]'); if (x) x.focus(); return; }
    const b = { id: s.id || "b" + uid().slice(1), key: f.key || "", name: first(f.name).slice(0, 60), type: f.type || "Fixed", amount: Math.round(amount * 100) / 100, period: f.period };
    if (s.id) D.bills = D.bills.map(x => x.id === s.id ? b : x); else D.bills.push(b);
    D.noBills = false;
  }
  if (s.kind === "acc") {
    const bal = blank(String(f.balance).trim()) ? null : num(f.balance);
    const a = { id: s.id || "a" + uid().slice(1), name: first(f.name).slice(0, 60), type: f.type, balance: bal === null && !blank(String(f.balance).trim()) ? NaN : bal, owner: D.mode === "with" ? (f.owner || null) : undefined };
    if (a.type === "Debt" && f.kind) a.kind = f.kind;
    if (a.kind === "mortgage" && !blank(String(f.home ?? "").trim())) { const h = num(f.home); a.home = h === null ? NaN : h; }
    const others = { ...D, accounts: D.accounts.filter(x => x.id !== a.id) }, m = M.accountError(others, a);
    if (m) { s.err = /home/i.test(m) ? { home: m } : /balance|owe/i.test(m) ? { balance: m } : { name: m }; draw(); const x = document.querySelector('.su-sheet [aria-invalid="true"]'); if (x) x.focus(); return; }
    if (D.mode !== "with") delete a.owner;
    if (s.id) D.accounts = D.accounts.map(x => x.id === s.id ? a : x); else D.accounts.push(a);
    D.none[s.sec] = false;
  }
  if (s.kind === "alloc") {
    const k = bucketOf(s.id), p = num(f.pct);
    if (p === null || p < 0 || p > 100) { s.err = { pct: "Enter a share from 0 to 100" }; draw(); return; }
    const cur = { ...M.currentPct(D) }; cur[k] = Math.round(p * 100) / 100;
    D.pct = cur; D.basis = M.planBasis(D);
    applyDest(s.id, f.dest, f);
  }
  if (s.kind === "src") {
    const p = D.people.find(x => x.id === s.id); if (p) p.src = cleanDest(f.dest);
    M.suggestPlaces(D, today()); // spending money (and a single person's bills) can now stay where pay lands; nothing chosen is changed
  }
  persist(); closeSheet();
}
const cleanDest = d => !d ? null : d.nw ? { nw: d.nw } : first(d.label) ? { label: first(d.label).slice(0, 60) } : null;
function applyDest(id, d) { const c = cleanDest(d); if (c) D.dest[id] = c; else delete D.dest[id]; }

/** A message goes as soon as what it asked for is there (it's checked again on Continue). */
function clearIfFixed(el) {
  if (!el.getAttribute("aria-invalid") || !tried[D.stage]) return;
  if (M.checkStep(D, D.stage, todayY())[el.dataset.su]) return;
  el.removeAttribute("aria-invalid"); el.removeAttribute("aria-describedby");
  el.closest(".su-field")?.classList.remove("bad"); document.getElementById(el.id + "e")?.remove();
}

/* ---------- events ---------- */
export function initSetupEvents() {
  // the keyboard: keep the footer and sheets above it
  const vv = window.visualViewport;
  if (vv) { const kb = () => document.documentElement.style.setProperty("--su-kb", Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + "px"); vv.addEventListener("resize", kb); vv.addEventListener("scroll", kb); }
  document.addEventListener("input", e => {
    const el = e.target; if (!app.setup || !D || !el.closest || !el.closest(".su-host")) return;
    if (el.dataset.su) {
      if (el.type === "radio" || el.type === "checkbox") return; // (handled on change)
      setField(el.dataset.su, el);
      clearIfFixed(el);
      return;
    }
    if (el.dataset.sh && sheet) {
      const r = readSheet(el.dataset.sh, el);
      if (r === "conv") { const c = document.querySelector(".su-sheet .su-conv"); if (c) { const keep = sheet; sheet = { ...keep, fresh: false }; const tmp = document.createElement("div"); tmp.innerHTML = sheetHTML(); const nc = tmp.querySelector(".su-conv"); if (nc) c.innerHTML = nc.innerHTML; sheet = keep; } }
    }
  });
  document.addEventListener("change", e => {
    const el = e.target; if (!app.setup || !D || !el.closest || !el.closest(".su-host")) return;
    if (el.name === "sumode") {
      D.mode = el.value;
      if (D.mode === "with" && D.people.length < 2) D.people.push(M.person(""));
      persist(); draw(); return;
    }
    if (el.dataset.su) {
      setField(el.dataset.su, el);
      clearIfFixed(el);
      const [k, i] = el.dataset.su.split(".");
      if (k === "pay") el.value = blank(num(el.value)) ? "" : fmt(num(el.value));
      // pay, how often, last payday: update in place (never redraw under someone's finger)
      if (k === "name") return; // typed text: nothing else on screen depends on it yet
      if (k === "pay" || k === "freq" || k === "payday") {
        const nx = document.getElementById("suNx" + i); if (nx) nx.innerHTML = nextNote(Number(i));
        return;
      }
      draw(); // a box ticked, or whose payday: what's shown changes (focus stays put)
      return;
    }
    if (el.dataset.sh && sheet) { if (readSheet(el.dataset.sh, el) === true) draw(); }
  });
  document.addEventListener("keydown", e => {
    if (!app.setup || !D) return;
    if (e.key === "Escape" && sheet) { e.preventDefault(); closeSheet(); return; }
    if (e.key === "Tab" && sheet) { // keep the keyboard inside the sheet
      const f = [...document.querySelectorAll(".su-sheet input:not(.sr-only), .su-sheet select, .su-sheet button, .su-sheet label.su-chip")].filter(x => x.offsetParent);
      if (f.length && e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (f.length && !e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if (e.key === "Enter" && e.target.matches && e.target.matches(".su-host input[type=text], .su-host input[type=date]")) {
      e.preventDefault(); if (sheet) sheetOk(); else if (mode === "step" && D.stage < 5) next();
    }
  });
  document.addEventListener("click", e => {
    if (!app.setup) return;
    const b = e.target.closest("[data-sa]"); if (!b || b.disabled || !b.closest(".su-host")) return;
    const act = b.dataset.sa, id = b.dataset.id;
    // A double tap is one step, not two: its second click lands on the next screen's button.
    if (e.detail > 1 && ["next", "back", "goto", "confirm", "resume", "playbook", "home"].includes(act)) return;
    if (act === "back") { if (D && D.stage > 1) go(D.stage - 1); return; }
    if (act === "next") return next();
    if (act === "confirm") return confirmPlan();
    if (act === "resume") { mode = "step"; draw(); return; }
    if (act === "restart") {
      if (!confirm("Start setup again? What you’ve entered so far will be cleared from this device.")) return;
      const keep = { mode: D.mode, me: D.people[0].name, others: D.people.slice(1).map(p => p.name) };
      D = M.newDraft(keep); D.stage = 1; tried = {}; mode = "step"; persist(); draw(); return;
    }
    if (act === "goto") { go(Number(id)); return; }
    if (act === "playbook") return leave("home", true);
    if (act === "home") return leave("home", false);
    if (act === "more") { moreChips = !moreChips; draw(); return; }
    if (act === "chip") {
      const it = id && byKey(id), have = id && D.bills.find(x => x.key === id);
      if (have) return openSheet({ kind: "bill", id: have.id, f: { ...have, amount: have.amount === null ? "" : String(have.amount) } });
      return openSheet({ kind: "bill", id: null, f: { key: id || "", name: it ? it.name : "", type: it ? it.type : "Fixed", amount: "", period: it ? it.period : "Month" } });
    }
    if (act === "bill") { const x = D.bills.find(y => y.id === id); if (x) openSheet({ kind: "bill", id, f: { ...x, amount: blank(x.amount) ? "" : String(x.amount) } }); return; }
    if (act === "rmbill") {
      const x = D.bills.find(y => y.id === id); D.bills = D.bills.filter(y => y.id !== id); persist(); draw();
      toast(`${x ? x.name : "Bill"} removed`); const nb = document.querySelector('.su-host [data-sa="chip"]'); if (nb && !document.querySelector(".su-host .su-x")) nb.focus(); return;
    }
    if (act === "acc-add") return openSheet({ kind: "acc", id: null, sec: id, f: { name: "", type: M.SECTION_TYPES[id][0], balance: "", owner: D.mode === "with" ? (id === "bank" ? D.people[0].id : null) : null } });
    if (act === "acc") {
      const a = D.accounts.find(x => x.id === id); if (!a) return;
      const sec = Object.keys(M.SECTION_TYPES).find(k => M.SECTION_TYPES[k].includes(a.type));
      return openSheet({ kind: "acc", id, sec, f: { ...a, balance: blank(a.balance) ? "" : String(a.balance), owner: a.owner || null } });
    }
    if (act === "alloc") return openSheet({ kind: "alloc", id, f: { pct: fmt(n(M.currentPct(D)[bucketOf(id)])), dest: D.dest[id] ? { ...D.dest[id] } : null } });
    if (act === "src") { const p = D.people.find(x => x.id === id); if (p) openSheet({ kind: "src", id, f: { dest: p.src ? { ...p.src } : null } }); return; }
    if (act === "pct-" || act === "pct+") {
      const v = Math.max(0, Math.min(100, Math.round((n(num(sheet.f.pct)) + (act === "pct+" ? 1 : -1)) * 100) / 100));
      sheet.f.pct = fmt(v); draw(); return;
    }
    if (act === "sheet-x") return closeSheet();
    if (act === "sheet-ok") return sheetOk();
    if (act === "sheet-rm") {
      if (sheet.kind === "bill") D.bills = D.bills.filter(x => x.id !== sheet.id);
      if (sheet.kind === "acc") {
        D.accounts = D.accounts.filter(x => x.id !== sheet.id);
        D.people.forEach(p => { if (p.src && p.src.nw === sheet.id) p.src = null; });
        Object.keys(D.dest).forEach(k => { if (D.dest[k].nw === sheet.id) delete D.dest[k]; });
      }
      persist(); opener = null; sheet = null; draw(); return;
    }
  });
}
