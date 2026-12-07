// COPY of js/model/ — don't edit here. Change js/model/ and run: node tools/sync-function.mjs
/* The shape of a budget (version 4), plus helpers to change it safely.

   In memory, lists are ordinary arrays (easy to loop over and draw).
   In the database, every list is stored as an object keyed by each item's id,
   with a `pos` number giving the order. That way two people editing different
   rows at the same time never overwrite each other (see js/sync/ops.js). */

import { uid, clone } from "./util.js";
import { needsWealthFormat, FORMAT_BASE, FORMAT_WEALTH } from "./wealth.js";
export { FORMAT_BASE, FORMAT_WEALTH };

/** The newest budget format this app understands (and can write). Phase 13C.3: 5, for the new kinds of
    asset and liability. A budget is only saved as 5 once it uses them (see formatFor); until then it
    stays 4, so apps from before 13C.3 keep opening it. */
export const VERSION = FORMAT_WEALTH;
export const MAX_PEOPLE = 4;

/** Person colours. Each key has matching CSS variables (--c-<key>, -tint, -edge) in css/app.css,
    and a family of shades used for that person's accounts in the charts. */
export const PERSON_COLOURS = {
  blue:  { label: "Blue",  hex: "#2F6DB5", fam: ["#2F6DB5", "#5D93D0", "#92B8E3", "#1F4F85"] },
  gold:  { label: "Gold",  hex: "#A9720A", fam: ["#C08510", "#DDA944", "#ECCB80", "#8E620B"] },
  coral: { label: "Coral", hex: "#C0603C", fam: ["#C0603C", "#D88A6B", "#8E452B", "#E6B39B"] },
  rose:  { label: "Rose",  hex: "#B04A7C", fam: ["#B04A7C", "#CD79A3", "#86345C", "#E3AECA"] },
  slate: { label: "Slate", hex: "#4F6B7A", fam: ["#4F6B7A", "#7894A3", "#36505D", "#A9C0CC"] },
  // Phase 8: three more, so bigger households stay easy to tell apart
  teal:   { label: "Teal",   hex: "#1E7A72", fam: ["#1E7A72", "#4EA39A", "#14574F", "#8CCBC3"] },
  purple: { label: "Purple", hex: "#7A4AAE", fam: ["#7A4AAE", "#9C77CA", "#5A3484", "#C6AEE5"] },
  green:  { label: "Green",  hex: "#4A7A24", fam: ["#4A7A24", "#73A24A", "#365A19", "#A8CB86"] },
};
export const COLOUR_KEYS = Object.keys(PERSON_COLOURS);

/** Account "roles": the built-in accounts other tabs read from. They can be renamed but not deleted.
    A role is the allocation's PURPOSE (what the money is for). Who it belongs to is separate: an
    allocation with an owner is that person's; one without is shared by the household. */
export const ROLES = {
  spending: "Feeds the Joint spending tab",
  emergency: "Feeds the emergency fund",
  goals: "Feeds the joint goals",
  invest: "Feeds the Investments tab",
  personalGoals: "Feeds this person’s goals",
};
/** The same notes, worded for a solo or shared budget. */
export const roleNote = (role, S) => isShared(S) ? ROLES[role]
  : ({ spending: "Feeds the Spending tab", emergency: "Feeds the emergency fund", goals: "Feeds your goals", invest: "Feeds the Investments tab", personalGoals: "Feeds your personal goals" })[role];

/* ---------- solo or shared (Phase 8) ----------
   state.mode is who the budget is FOR: "solo" ("Just me") or "shared" ("With someone"), chosen during
   setup and changeable in Household settings. Budgets from before Phase 8 have no mode; for those we
   go by the number of people, as the app always has. Adding a second person always makes it shared
   in how things are shown, but never moves anyone's money. */
export const MODES = ["solo", "shared"];
export const isShared = S => !!S && ((S.people || []).length > 1 || S.mode === "shared");

/* ---------- what setup recorded (Phase 13C.1) ----------
   state.setup (optional; budgets from before 13C.1 have none) = { completed: "YYYY-MM-DD", none: [...] }.
   none lists the things the person truthfully said they don't have, so the app doesn't keep asking:
   "bills" (no regular bills), "bank" (no bank account), "invest" (no investments or KiwiSaver) and
   "debts" (nothing owed). It's only ever an answer they gave; it never changes a number. */
export const NONE_KEYS = ["bills", "bank", "invest", "debts"];
export const saidNone = (S, key) => !!(S && S.setup && Array.isArray(S.setup.none) && S.setup.none.includes(key));

/* ---------- format compatibility (Phase 13C.2) ----------
   state.version says which budget FORMAT a budget is saved in. This copy of the app understands
   formats up to VERSION. A budget saved by a newer app (a higher number) may hold things this copy
   doesn't know about, like new kinds of accounts, and "tidying it up" here would quietly lose them
   or turn it back into an older format. So it is never read as a budget, converted or saved here:
   the app asks you to update instead, and the budget stays exactly as it is.
   A version that isn't a number we recognise counts as newer too: when unsure, don't touch it.
   Rule for later phases: any change an older app couldn't handle safely MUST raise VERSION. */
export class NewerFormatError extends Error {
  constructor(found) {
    super("This budget was saved by a newer version of Moni Money. Update the app to open it.");
    this.name = "NewerFormatError";
    this.code = "newer-format";
    this.found = found;
  }
}
/** The format a saved budget says it's in: a number, null when it doesn't say (older budgets,
    or an empty one), or NaN when it says something unreadable. */
export function formatOf(doc) {
  if (!doc || typeof doc !== "object" || doc.version === undefined || doc.version === null) return null;
  const v = typeof doc.version === "string" && doc.version.trim() !== "" ? Number(doc.version) : doc.version;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : NaN;
}
/** True when this copy of the app must not read, convert or save this budget. */
export function isNewerFormat(doc) {
  const v = formatOf(doc);
  return v !== null && !(v <= VERSION);
}
export function assertReadable(doc) {
  if (isNewerFormat(doc)) throw new NewerFormatError(doc.version);
}
/** True for a budget already in a format this app uses as it is (4 or 5, the database's keyed shape):
    no conversion, no whole-budget "upgrade" save. */
export function isCurrentFormat(doc) {
  const v = formatOf(doc);
  return Number.isInteger(v) && v >= FORMAT_BASE && v <= VERSION && !Array.isArray(doc.people);
}
/** The format a budget must be saved in: never lower than it already is, and 5 once it holds
    anything a format-4 app couldn't show correctly (Phase 13C.3). */
export function formatFor(s) {
  const v = formatOf(s);
  return Math.max(FORMAT_BASE, Number.isInteger(v) && v <= VERSION ? v : 0, needsWealthFormat(s) ? FORMAT_WEALTH : 0);
}
export const isNewerFormatError = e => !!e && (e.code === "newer-format" || e.hint === "mb_newer_format");

/* ---------- order within lists ---------- */
/** The position number for a new item at the end of a list. */
export const nextPos = list => list.reduce((m, x) => Math.max(m, typeof x.pos === "number" ? x.pos : 0), 0) + 1;
/** Sort by position, then id so the order is the same on every device. */
export const byPos = (a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity) || String(a.id).localeCompare(String(b.id));

/** Move list[from] to index `to`, changing only the moved item's `pos` where possible. */
export function moveItem(list, from, to) {
  if (from === to || from < 0 || from >= list.length) return;
  const [it] = list.splice(from, 1);
  list.splice(to, 0, it);
  const before = list[to - 1], after = list[to + 1];
  const lo = before ? before.pos : (after ? after.pos - 2 : 0);
  const hi = after ? after.pos : lo + 2;
  if (typeof lo === "number" && typeof hi === "number" && hi - lo > 1e-6) it.pos = (lo + hi) / 2;
  else list.forEach((x, i) => { x.pos = i + 1; }); // gap too small: renumber everything
}
/** Give every item in a list a clean 1, 2, 3… position. */
export const renumber = list => { list.forEach((x, i) => { x.pos = i + 1; }); return list; };

/* ---------- people ---------- */
export function makePerson(fields = {}, taken = []) {
  const colour = fields.colour || COLOUR_KEYS.find(k => !taken.includes(k)) || "blue";
  return { id: fields.id || uid(), name: fields.name ?? "", colour, freq: fields.freq || "fortnightly",
           pay: fields.pay ?? null, payday: fields.payday || "", pos: fields.pos ?? 1 };
}
export const personalGoalsName = name => `${name || "Personal"} — Personal Goals`;

/** Add a person, with their own personal-goals account and goal list. */
export function addPerson(state, fields = {}) {
  if (state.people.length >= MAX_PEOPLE) throw new Error(`A household can have up to ${MAX_PEOPLE} people.`);
  const p = makePerson({ ...fields, pos: nextPos(state.people) }, state.people.map(x => x.colour));
  state.people.push(p);
  state.accounts.push({ id: uid(), name: personalGoalsName(p.name), type: "Personal", owner: p.id, role: "personalGoals", split: {}, pos: nextPos(state.accounts) });
  state.goals.personal[p.id] = [];
  return p;
}

/** Remove a person, their percentages, their personal accounts and their personal goals. */
export function removePerson(state, pid) {
  if (state.people.length <= 1) throw new Error("A budget needs at least one person.");
  state.people = state.people.filter(p => p.id !== pid);
  state.accounts = state.accounts.filter(a => a.owner !== pid);
  state.accounts.forEach(a => { if (a.split) delete a.split[pid]; });
  state.goals.joint.forEach(g => { if (g.split) delete g.split[pid]; });
  delete state.goals.personal[pid];
}

/** Rename helper: keeps a person's personal-goals account name in step when it still uses the default. */
export function renamePerson(state, pid, name) {
  const p = state.people.find(x => x.id === pid); if (!p) return;
  const acc = state.accounts.find(a => a.owner === pid && a.role === "personalGoals");
  if (acc && (acc.name === personalGoalsName(p.name) || !acc.name)) acc.name = personalGoalsName(name);
  p.name = name;
}

/* ---------- a fresh budget ---------- */
/** A new, empty budget for one person. (Phase 6: its starting accounts are named plainly, not "Joint …",
    since there's only one person; existing budgets keep whatever names they have.)
    mode "solo" (Phase 8): every allocation is this person's, with one Goals allocation.
    mode "shared": the household allocations are shared, plus this person's own personal goals.
    No mode: the shape budgets have always had (kept for anything that doesn't say). */
export function blankBudget({ name = "", mode } = {}) {
  const me = makePerson({ name, colour: "blue", pos: 1 });
  const acc = (id, name, type, role, pos, owner = null) => ({ id, name, type, owner, role, split: {}, pos });
  const solo = mode === "solo", T = solo ? "Personal" : "Joint", O = solo ? me.id : null;
  return {
    version: FORMAT_BASE, note: "", viewAs: "fortnight", ...(MODES.includes(mode) ? { mode } : {}),
    people: [me],
    accounts: [
      acc("js", "Spending", T, "spending", 1, O),
      acc("ef", "Emergency Fund", T, "emergency", 2, O),
      acc("jg", "Goals", T, "goals", 3, O),
      acc("ji", "Investments", "Investment", "invest", 4),
      ...(solo ? [] : [acc(uid(), personalGoalsName(name), "Personal", "personalGoals", 5, me.id)]),
    ],
    nw: { reviewed: "", accounts: [] },
    spend: [],
    goals: { ef: { id: "ef", name: "Emergency Fund", target: null, saved: null, account: "", deadline: "" }, joint: [], personal: { [me.id]: [] } },
    invest: { rate: 0.07, growth: 0, fee: 0 },
  };
}

/* ---------- arrays ⇄ stored (keyed) form ---------- */
const keyed = arr => Object.fromEntries((arr || []).map((x, i) => [x.id, { ...x, pos: typeof x.pos === "number" ? x.pos : i + 1 }]));
/* Items without an id are skipped: that happens if one person deletes a row while
   someone else is still typing in it. The delete wins, rather than leaving half a row. */
const listed = obj => Object.entries(obj || {}).filter(([k, x]) => x && typeof x === "object" && x.id === k).map(([, x]) => x).sort(byPos);

/** In-memory budget → the shape saved in the database. */
export function toStored(s) {
  const out = clone(s);
  out.version = formatFor(s); // (13C.3) 5 is written in the same save that adds the first new-format account
  if (typeof s.version !== "number" || s.version < out.version) s.version = out.version; // …and remembered, so later saves never lower it
  out.people = keyed(s.people);
  out.accounts = keyed(s.accounts);
  out.nw = { ...out.nw, accounts: keyed(s.nw.accounts) };
  out.spend = keyed(s.spend);
  out.goals = { ...out.goals, joint: keyed(s.goals.joint),
    personal: Object.fromEntries(Object.entries(s.goals.personal || {}).map(([pid, L]) => [pid, keyed(L)])) };
  return out;
}

/** Saved shape → in-memory budget, filling in anything missing so the app never trips over a gap. */
export function fromStored(input) {
  const d = clone(input), s = clone(input); // never share objects with the input
  s.people = listed(d.people);
  s.accounts = listed(d.accounts);
  s.nw = { reviewed: "", ...(d.nw || {}), accounts: listed(d.nw && d.nw.accounts) };
  s.spend = listed(d.spend);
  const g = d.goals || {};
  s.goals = { ...g, ef: { id: "ef", name: "Emergency Fund", target: null, saved: null, account: "", deadline: "", ...(g.ef || {}) },
    joint: listed(g.joint),
    personal: Object.fromEntries(Object.entries(g.personal || {}).map(([pid, L]) => [pid, listed(L)])) };
  return normalise(s);
}

/** Make sure every required field exists. Safe to run any number of times. */
export function normalise(s) {
  assertReadable(s); // (Phase 13C.2) never turn a newer budget into this format
  s.version = formatFor(s); // (13C.3) keeps 4 or 5 as saved; never lower; 5 when the data needs it
  if (s.note === undefined) s.note = "";
  if (!["week", "fortnight", "month"].includes(s.viewAs)) s.viewAs = "fortnight";
  if (s.mode !== undefined && !MODES.includes(s.mode)) delete s.mode; // (never added: old budgets stay as they are)
  if (s.setup !== undefined) { // (never added either: only setup writes it)
    if (!s.setup || typeof s.setup !== "object" || Array.isArray(s.setup)) delete s.setup;
    else s.setup = { ...s.setup, completed: typeof s.setup.completed === "string" ? s.setup.completed : "", none: Array.isArray(s.setup.none) ? [...new Set(s.setup.none.filter(k => NONE_KEYS.includes(k)))] : [] };
  }
  s.invest = { rate: 0.07, growth: 0, fee: 0, ...(s.invest || {}) };
  s.people.forEach((p, i) => {
    if (!PERSON_COLOURS[p.colour]) p.colour = COLOUR_KEYS[i % COLOUR_KEYS.length];
    if (!["weekly", "fortnightly", "monthly"].includes(p.freq)) p.freq = "fortnightly";
    if (p.payday === undefined) p.payday = "";
    if (s.goals.personal[p.id] === undefined) s.goals.personal[p.id] = [];
  });
  s.accounts.forEach(a => { if (!a.split || typeof a.split !== "object") a.split = {}; if (a.owner === undefined) a.owner = null; if (a.role === undefined) a.role = null; });
  s.goals.joint.forEach(g => { if (!g.split || typeof g.split !== "object") g.split = {}; });
  s.spend.forEach(x => { if (!("due" in x)) x.due = null; if (!("aside" in x)) x.aside = null; });
  return s;
}
