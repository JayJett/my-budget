/* Phase 13C.1: the setup guide's thinking, with no page code (tested in tests/setup.test.js).

   Setup collects a draft in five steps and builds ONE budget from it at the end:
     1 Your budget    who it's for ("solo" | "with") and everyone's first name
     2 Your income    each person's take-home pay, how often, last payday (a partner may add theirs later)
     3 Your bills     regular bills (shared bills, for a couple), or a truthful "none"
     4 Your accounts  real accounts and debts in three sections, each added to or truthfully "none"
     5 Your payday plan   a plan built around the bills, where each part goes, then Confirm

   Nothing here is guessed or made up: no pay, payday, bill, account, balance or destination is ever
   filled in for someone. Every id (people, bills, accounts, allocations) is fixed in the draft, so
   building the budget again (a retry, a refresh) gives exactly the same budget and can't add anything
   twice. The money rules are the existing ones: compute, paydayPlan and readiness are used as they are.

   draft = {
     v: 1, stage, done,                 // where you are, and how many steps are finished
     mode: "solo" | "with",
     people: [{ id, name, pay, freq, payday, later, src }],  // [0] is you; later: "will add their pay when they join"
     bills: [{ id, key, name, type, amount, period }], noBills,
     accounts: [{ id, name, type, balance, owner, kind }], none: { bank, invest, debts },
     pct: { bucketKey: % } | null, basis,   // the plan (whole or 2dp %), and what it was suggested from
     dest: { allocationId: { nw } | { label } },
   } */
import { suggestSplit, buildBudget, splitTotal } from "./onboarding.js";
import { compute } from "./calc.js";
import { readiness } from "./readiness.js";
import { paydayPlan, earners, DEST_TYPES } from "./payday.js";
import { paydayErrors } from "./onboarding.js";
import { perYear, BILL_PERIODS } from "./periods.js";
import { MAX_PEOPLE } from "./schema.js";
import { n, blank, uid, ymd } from "./util.js";
import { validKind, MAX_AMOUNT } from "./wealth.js";

export const DRAFT_V = 1;
export const STEPS = ["Your budget", "Your income", "Your bills", "Your accounts", "Your payday plan"];
export const FREQS = ["weekly", "fortnightly", "monthly"];

/** A new draft. me: your first name (from your login, if known). */
export function newDraft({ mode = null, me = "", others = [] } = {}) {
  return {
    v: DRAFT_V, stage: 1, done: 0, mode,
    people: [person(me), ...(mode === "with" ? (others.length ? others : [""]).map(nm => person(nm)) : [])],
    bills: [], noBills: false,
    accounts: [], none: { bank: false, invest: false, debts: false },
    pct: null, basis: "", dest: {},
  };
}
export const person = (name = "") => ({ id: "p" + uid().slice(0, 8), name: String(name || ""), pay: null, freq: "fortnightly", payday: "", later: false, src: null });

/** People whose pay is in the plan now (you, and anyone who hasn't left theirs for later). */
export const payers = D => D.people.filter((p, i) => i === 0 || !p.later);

/* ---------- step checks: { field: message }, empty when the step is complete ---------- */
const name = s => String(s || "").trim();
export function checkStep(D, step, todayYmd) {
  const e = {};
  if (step === 1) {
    if (D.mode !== "solo" && D.mode !== "with") e.mode = "Choose who this budget is for";
    if (!name(D.people[0] && D.people[0].name)) e["name.0"] = "Add your first name";
    if (D.mode === "with") {
      if (D.people.length < 2) e["name.1"] = "Add their first name";
      D.people.slice(1).forEach((p, i) => { if (!name(p.name)) e[`name.${i + 1}`] = "Add their first name"; });
    }
  }
  if (step === 2) {
    D.people.forEach((p, i) => {
      if (i > 0 && p.later) return;
      if (!(n(p.pay) > 0)) e[`pay.${i}`] = i ? `Add ${name(p.name) || "their"}’s take-home pay, or tick that they’ll add it` : "Add your take-home pay";
      if (!FREQS.includes(p.freq)) e[`freq.${i}`] = "Choose how often";
    });
    const pd = paydayErrors(D.people.map((p, i) => i > 0 && p.later ? { pay: null } : { pay: n(p.pay) > 0 ? p.pay : 1, payday: p.payday }), todayYmd);
    Object.entries(pd).forEach(([i, m]) => { const k = Number(i), nm = name(D.people[k].name); e[`payday.${k}`] = k && m === "Add the date you were last paid" ? `Add the date ${nm || "they were"}${nm ? " was" : ""} last paid` : m; });
  }
  if (step === 3) {
    D.bills.forEach(b => { if (!(n(b.amount) > 0)) e[`bill.${b.id}`] = "Add an amount, or remove it"; if (!name(b.name)) e[`billname.${b.id}`] = "Give it a name"; });
    if (!D.bills.length && !D.noBills) e.bills = "Add your regular bills, or tick that you don’t have any";
  }
  if (step === 4) {
    for (const [sec, types] of Object.entries(SECTION_TYPES)) {
      if (!D.accounts.some(a => types.includes(a.type)) && !D.none[sec]) e[`sec.${sec}`] = SECTION_NEED[sec];
    }
    D.accounts.forEach(a => { const m = accountError(D, a); if (m) e[`acc.${a.id}`] = m; });
  }
  if (step === 5) {
    const R = planCheck(D, todayYmd);
    if (!R.ready) e.plan = R.reason;
  }
  return e;
}
export const SECTION_TYPES = { bank: ["Operating", "Savings"], invest: ["Investment", "Super"], debts: ["Debt"] };
const SECTION_NEED = {
  bank: "Add your everyday or savings account, or tick that you don’t have one",
  invest: "Add your KiwiSaver or investments, or tick that you don’t have any",
  debts: "Add what you owe, or tick that you don’t owe anything",
};
/** Why an account can't be kept yet ("" when it's fine). Names must be different (goals find accounts by name). */
export function accountError(D, a) {
  if (!name(a.name)) return "Give the account a name";
  if (!Object.values(SECTION_TYPES).flat().includes(a.type)) return "Choose what kind of account it is";
  if (a.balance !== null && a.balance !== undefined && !(Number.isFinite(Number(a.balance)) && Number(a.balance) >= 0)) return a.type === "Debt" ? "Enter what you owe as a positive number" : "Enter the balance as a number (0 or more)";
  if (D.accounts.some(x => x.id !== a.id && name(x.name).toLowerCase() === name(a.name).toLowerCase())) return "You already have an account with that name";
  if (a.home !== undefined && a.home !== null && !(Number.isFinite(Number(a.home)) && Number(a.home) >= 0 && Number(a.home) <= MAX_AMOUNT)) return "Enter your home’s value as a number (0 or more), or leave it blank";
  return "";
}
/** The first step that isn't complete (6 when everything is). */
export function firstIncomplete(D, todayYmd) {
  for (let s = 1; s <= 5; s++) if (Object.keys(checkStep(D, s, todayYmd)).length) return s;
  return 6;
}

/* ---------- bills ---------- */
export const billPerYear = b => n(b.amount) > 0 ? n(b.amount) * perYear(BILL_PERIODS.includes(b.period) ? b.period : "Month") : 0;
export const billsPerYear = D => D.noBills ? 0 : D.bills.reduce((s, b) => s + billPerYear(b), 0);
export const incomePerYear = D => payers(D).reduce((s, p) => s + n(p.pay) * perYear(p.freq || "fortnightly"), 0);

/* ---------- the plan: built around the bills ----------
   Bills get the smallest whole % of pay that covers them (rounded UP, so they're always covered).
   What's left is shared across the other parts in the usual starting proportions, in whole %, adding
   to exactly 100. No bills: the bills part is 0%. Bills more than pay: the bills part is 100% and the
   plan can't be confirmed (planCheck says why). Everyone puts in the same % of their own pay. */
export function suggestPlan(D) {
  const answers = { mode: D.mode === "solo" ? "solo" : "shared", purpose: D.mode === "solo" ? "solo" : "household", people: payers(D), have: {} };
  const base = suggestSplit(answers);
  const inc = incomePerYear(D), bills = billsPerYear(D);
  const need = inc > 0 ? Math.ceil(Math.round(bills / inc * 100 * 1e6) / 1e6) : 0;
  const billsPct = Math.min(100, Math.max(0, need));
  const others = base.buckets.filter(b => b.key !== "essentials" && n(b.pct) > 0);
  const W = others.reduce((s, b) => s + n(b.pct), 0), rest = 100 - billsPct;
  const raw = others.map(b => W ? rest * n(b.pct) / W : 0), whole = raw.map(Math.floor);
  let left = rest - whole.reduce((s, x) => s + x, 0);
  raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i).forEach(({ i }) => { if (left > 0) { whole[i]++; left--; } });
  const pct = { essentials: billsPct };
  others.forEach((b, i) => { pct[b.key] = whole[i]; });
  base.buckets.forEach(b => { if (!(b.key in pct)) pct[b.key] = 0; });
  return { pct, billsOver: need > 100, mode: base.mode };
}
/** What the plan was suggested from: when this changes, the suggestion is made again. */
export const planBasis = D => JSON.stringify([D.mode, payers(D).map(p => [p.id, n(p.pay), p.freq]), D.noBills ? 0 : D.bills.map(b => [n(b.amount), b.period])]);
/** The plan to use: the person's own changes if the basis is unchanged, else a fresh suggestion. */
export function currentPct(D) {
  if (D.pct && D.basis === planBasis(D)) return D.pct;
  return suggestPlan(D).pct;
}
export function splitOf(D, pct = currentPct(D)) {
  const answers = { mode: D.mode === "solo" ? "solo" : "shared", purpose: D.mode === "solo" ? "solo" : "household", people: payers(D), have: {} };
  const base = suggestSplit(answers);
  return { ...base, buckets: base.buckets.map(b => ({ ...b, pct: n(pct[b.key]) })) };
}
export const planTotal = pct => splitTotal(Object.values(pct).map(v => ({ pct: v })));

/* ---------- building the budget (the same every time for the same draft) ---------- */
/**
 * The whole budget the draft describes. today: a Date. Allocation ids are fixed (js, ef, jg, ji,
 * fun-<person>, personalGoals-<person>), so destinations chosen in step 5 always find their allocation.
 */
export function buildFromDraft(D, today) {
  const split = splitOf(D);
  const people = D.people.map((p, i) => ({ id: p.id, name: name(p.name), pay: i > 0 && p.later ? null : (n(p.pay) > 0 ? n(p.pay) : null), freq: p.freq, payday: i > 0 && p.later ? "" : p.payday }));
  const S = buildBudget({ mode: D.mode === "solo" ? "solo" : "shared", purpose: D.mode === "solo" ? "solo" : "household", people, have: {} }, split, today, { stableIds: true });
  // buildBudget drops a person with no name and no pay; setup always has names, so nobody is dropped.
  S.spend = D.noBills ? [] : D.bills.filter(b => n(b.amount) > 0).map((b, i) => ({ id: b.id, name: name(b.name), type: b.type || "Fixed", amount: Math.round(n(b.amount) * 100) / 100, period: BILL_PERIODS.includes(b.period) ? b.period : "Month", notes: "", due: null, aside: null, pos: i + 1 }));
  const shared = D.mode === "with";
  S.nw.accounts = D.accounts.map((a, i) => ({ id: a.id, name: name(a.name), type: a.type, balance: a.balance === null || a.balance === undefined || a.balance === "" ? null : Math.round(Number(a.balance) * 100) / 100,
    ...(shared ? { owner: a.owner || null } : {}), ...(a.type === "Debt" && validKind("Debt", a.kind) ? { kind: a.kind } : {}), pos: i + 1 }));
  // Phase 13C.3 (D5): a mortgage with "your home's estimated value" adds the home, estimated and linked
  // to it (so its equity shows). Only when a value was given: never an invented home.
  D.accounts.forEach(a => {
    if (a.type !== "Debt" || a.kind !== "mortgage" || a.home === null || a.home === undefined || a.home === "" || !Number.isFinite(Number(a.home))) return;
    const m = S.nw.accounts.find(x => x.id === a.id), taken = new Set(S.nw.accounts.map(x => x.name.toLowerCase()));
    let nm = "Our home", k = 2; while (taken.has(nm.toLowerCase())) nm = `Our home ${k++}`;
    const h = { id: "h" + a.id, name: nm, type: "Property", kind: "home", balance: Math.round(Number(a.home) * 100) / 100, est: true, valued: ymd(today), ...(shared ? { owner: a.owner || null } : {}), pos: S.nw.accounts.length + 1 };
    S.nw.accounts.push(h); m.property = h.id;
  });
  if (S.nw.accounts.some(a => a.balance !== null)) S.nw.reviewed = ymd(today);
  // where pay goes in, and where each part goes: only what was chosen, and only to real accounts or a named place
  const ok = d => d && (d.nw ? S.nw.accounts.some(a => a.id === d.nw && DEST_TYPES.includes(a.type)) : !blank(name(d.label)));
  S.people.forEach(p => { const src = (D.people.find(x => x.id === p.id) || {}).src; if (ok(src)) p.src = clean(src); });
  S.accounts.forEach(a => { const d = D.dest[a.id]; if (ok(d)) a.dest = clean(d); });
  const none = [D.noBills && "bills", ...["bank", "invest", "debts"].filter(k => D.none[k] && !D.accounts.some(a => SECTION_TYPES[k].includes(a.type)))].filter(Boolean);
  S.setup = { completed: ymd(today), none };
  return S;
}
const clean = d => d.nw ? { nw: d.nw } : { label: name(d.label).slice(0, 60) };

/* ---------- is the plan ready? (the same readiness Home and the Payday Playbook use) ---------- */
export function planCheck(D, todayYmd, today = todayDate(todayYmd)) {
  const S = buildFromDraft(D, today), C = compute(S, today);
  const total = planTotal(currentPct(D));
  if (suggestPlan(D).billsOver && billsPerYear(D) > incomePerYear(D) + 0.005) return { ready: false, reason: "Your bills are more than your pay", S, C, items: [{ id: "billsover" }] };
  const items = [];
  for (const p of earners(S)) {
    const R = readiness(S, C, today, p.id);
    R.items.forEach(x => items.push({ ...x, person: p.id }));
    if (!p.src) items.push({ id: "src", person: p.id });
  }
  const hh = readiness(S, C, today);
  hh.items.filter(x => x.id === "short" || x.id === "nobudget").forEach(x => { if (!items.some(y => y.id === x.id)) items.push(x); });
  const ORDER = ["over", "left", "short", "nobudget", "src", "dest"];
  items.sort((a, b) => (ORDER.indexOf(a.id) + 99) % 99 - (ORDER.indexOf(b.id) + 99) % 99);
  const reason = !items.length ? "" : items[0].id === "over" ? "Your plan adds up to more than your pay"
    : items[0].id === "left" ? "Some of your pay doesn’t have a plan yet"
    : items[0].id === "short" || items[0].id === "nobudget" ? "Your bills part doesn’t cover your bills"
    : items[0].id === "src" ? "Choose where your pay goes in"
    : items[0].id === "dest" ? "Choose where each part goes" : "Your plan isn’t finished";
  return { ready: !items.length && Math.round(total * 100) === 10000, reason: reason || (Math.round(total * 100) !== 10000 ? "Your plan doesn’t add up to your pay" : ""), S, C, items };
}
const todayDate = y => { const [a, b, c] = String(y).split("-").map(Number); return new Date(a, b - 1, c); };

/** A plain summary of the payday instructions for one person (for the plan and the done screen). */
export const instructions = (S, pid, today) => paydayPlan(S, pid, today);

/* ---------- suggested places (only real accounts, only when there's exactly one that fits) ---------- */
/** Fill in where pay goes and where each part goes, where there's exactly one sensible account and
    nothing has been chosen yet. Never invents an account; anything unclear stays "Choose". */
export function suggestPlaces(D, today) {
  const S = buildFromDraft(D, today), acc = D.accounts;
  const shared = D.mode === "with";
  const mine = (pid, types) => acc.filter(a => types.includes(a.type) && (!shared || a.owner === pid || (!a.owner && D.people.length === 1)));
  const joint = types => acc.filter(a => types.includes(a.type) && (!shared || !a.owner));
  const one = L => L.length === 1 ? { nw: L[0].id } : null;
  payers(D).forEach(p => {
    if (p.src) return;
    p.src = one(mine(p.id, ["Operating"])) || (!shared ? one(acc.filter(a => a.type === "Operating")) : null);
  });
  for (const a of S.accounts) {
    if (D.dest[a.id] || !Object.values(a.split || {}).some(v => n(v) > 0)) continue;
    const owner = a.owner && D.people.find(p => p.id === a.owner);
    let d = null;
    if (a.role === null && owner) d = owner.src || null;                              // spending money stays where pay lands
    else if (a.role === "spending") d = shared ? one(joint(["Operating"])) : (D.people[0].src || null); // bills: the shared everyday account, or where your pay lands
    else if (["emergency", "goals"].includes(a.role)) d = shared ? one(joint(["Savings"])) : one(acc.filter(x => x.type === "Savings"));
    else if (a.role === "personalGoals" && owner) d = one(mine(owner.id, ["Savings"]));
    else if (a.role === "invest") d = one(acc.filter(x => x.type === "Investment"));
    if (d) D.dest[a.id] = { ...d };
  }
  return D;
}
export { MAX_PEOPLE };
