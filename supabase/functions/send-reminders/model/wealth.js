// COPY of js/model/ — don't edit here. Change js/model/ and run: node tools/sync-function.mjs
/* Phase 13C.3: what each Wealth account is, and the one net-worth calculation everything uses.

   An account (state.nw.accounts) keeps the shape it always had: { id, name, type, balance, owner, pos }.
   - type is the broad class. The five original types keep their meaning exactly: Operating
     ("Everyday"), Savings, Investment, Super (KiwiSaver) and Debt. Two are new: Property and Asset
     ("Other assets": vehicles, a business, anything else you own).
   - kind (optional) is the finer category: a term deposit is a Savings account with kind "term", a
     student loan is a Debt with kind "student". The most common choices store no kind at all, so
     every account from before 13C.3 is already correctly classified and nothing is converted.
   - est (optional): true when the value is an estimate (a valuation), not a known balance.
   - valued (optional, "YYYY-MM-DD"): when that value was last updated.
   - property (optional, mortgages only): the id of the Property account it's secured on.

   Nothing here ever fills in a balance, a valuation, a kind or a link. A blank balance is not $0:
   it's left out of the totals and the totals say so. */
import { n, blank, parseDate, daysBetween } from "./util.js";

/** The five types every app since version 4 understands. */
export const V4_TYPES = ["Operating", "Savings", "Investment", "Super", "Debt"];
export const ASSET_TYPES = ["Operating", "Savings", "Investment", "Super", "Property", "Asset"];
export const LIABILITY_TYPES = ["Debt"];
export const KNOWN_TYPES = [...ASSET_TYPES, ...LIABILITY_TYPES];

/** asset | liability | unknown (a type this app doesn't know: shown, never counted silently). */
export const sideOf = type => ASSET_TYPES.includes(type) ? "asset" : LIABILITY_TYPES.includes(type) ? "liability" : "unknown";

/** Every category you can choose, in the order the Add flow shows them. id is unique; (type, kind)
    is what's stored. kind null = the type's plain default, which stores no kind field. */
export const CATEGORIES = [
  { id: "everyday", type: "Operating", kind: null, label: "Everyday", group: "Money" },
  { id: "savings", type: "Savings", kind: null, label: "Savings", group: "Money" },
  { id: "term", type: "Savings", kind: "term", label: "Term deposit", group: "Money" },
  { id: "shares", type: "Investment", kind: null, label: "Shares and ETFs", group: "Investments" },
  { id: "fund", type: "Investment", kind: "fund", label: "Managed fund", group: "Investments" },
  { id: "kiwisaver", type: "Super", kind: null, label: "KiwiSaver or super", short: "KiwiSaver", group: "Investments" },
  { id: "home", type: "Property", kind: "home", label: "Home", group: "Property" },
  { id: "rental", type: "Property", kind: "rental", label: "Investment property", group: "Property" },
  { id: "vehicle", type: "Asset", kind: "vehicle", label: "Vehicle", group: "Other" },
  { id: "business", type: "Asset", kind: "business", label: "Business", group: "Other" },
  { id: "otherAsset", type: "Asset", kind: null, label: "Other asset", group: "Other" },
  { id: "mortgage", type: "Debt", kind: "mortgage", label: "Home mortgage", short: "Mortgage", group: "Owed" },
  { id: "rentalMortgage", type: "Debt", kind: "rentalMortgage", label: "Investment property mortgage", short: "Mortgage", group: "Owed" },
  { id: "student", type: "Debt", kind: "student", label: "Student loan", group: "Owed" },
  { id: "personal", type: "Debt", kind: "personal", label: "Personal loan", group: "Owed" },
  { id: "card", type: "Debt", kind: "card", label: "Credit card", group: "Owed" },
  { id: "vehicleFinance", type: "Debt", kind: "vehicleFinance", label: "Vehicle finance", group: "Owed" },
  { id: "bnpl", type: "Debt", kind: "bnpl", label: "Buy now, pay later", group: "Owed" },
  { id: "otherDebt", type: "Debt", kind: null, label: "Other debt", group: "Owed" },
];
export const category = id => CATEGORIES.find(c => c.id === id) || null;
/** The kinds each type allows. */
export const KINDS = Object.fromEntries(KNOWN_TYPES.map(t => [t, CATEGORIES.filter(c => c.type === t && c.kind).map(c => c.kind)]));
export const validKind = (type, kind) => !!kind && (KINDS[type] || []).includes(kind);
/** An account's category. A kind that doesn't fit its type reads as the type's default (the field is
    kept as it is; only its meaning is ignored). An unknown type has no category. */
export function categoryOf(a) {
  if (!a || !KNOWN_TYPES.includes(a.type)) return null;
  return CATEGORIES.find(c => c.type === a.type && c.kind === (validKind(a.type, a.kind) ? a.kind : null));
}
export const isMortgage = a => !!a && a.type === "Debt" && (a.kind === "mortgage" || a.kind === "rentalMortgage");
export const isProperty = a => !!a && a.type === "Property";
/** Kinds that are valued rather than read off a statement: the value is an estimate by default. */
export const valuedByDefault = type => type === "Property" || type === "Asset";

/** How the Wealth page groups accounts. Only a heading: the stored type is unchanged. */
export const GROUPS = [
  { key: "cash", title: "Cash and savings", types: ["Operating", "Savings"] },
  { key: "long", title: "Investments and KiwiSaver", types: ["Investment", "Super"] },
  { key: "prop", title: "Property", types: ["Property"] },
  { key: "other", title: "Other assets", types: ["Asset"] },
  { key: "owed", title: "Owed", types: ["Debt"] },
];
export const groupOf = type => GROUPS.find(g => g.types.includes(type)) || null;

/* ---------- format 5 (Phase 13C.3) ----------
   A budget only needs format 5 once it holds something a format-4 app couldn't show correctly: a
   Property or Other-asset account, or any of the new fields. Until then it stays format 4, readable
   by every app since version 4 ("lazy" upgrade). Once 5, never lower. */
const NEW_FIELDS = ["kind", "est", "valued", "property"];
export const FORMAT_BASE = 4, FORMAT_WEALTH = 5;
export function needsWealthFormat(S) {
  const L = (S && S.nw && S.nw.accounts) || [];
  const list = Array.isArray(L) ? L : Object.values(L || {});
  return list.some(a => a && typeof a === "object" && (a.type === "Property" || a.type === "Asset" || NEW_FIELDS.some(f => a[f] !== undefined && a[f] !== null)));
}

/* ---------- money in whole cents ---------- */
/** A balance in whole cents (blank → null). Every total is added up in cents, so $780,000 next to
    $3.18 never drifts. */
export const toCents = v => typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : null; // (a non-number never counted before either: it reads as "no value")
export const fromCents = c => c / 100;
/** A typed amount, rounded to cents (entry rule). */
export const roundCents = v => blank(v) || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100;
export const MAX_AMOUNT = 100000000;
/** Why an amount can't be saved, or "" when it's fine. Debts are entered as positive numbers. */
export function amountProblem(v, type) {
  if (blank(v)) return "";
  const x = Number(v);
  if (!Number.isFinite(x)) return "Enter a number";
  if (x < 0) return type === "Debt" ? "Enter what you owe as a positive number" : "Enter 0 or more";
  if (x > MAX_AMOUNT) return "That’s more than $100 million. Check the number";
  return "";
}

/* ---------- the calculation ---------- */
/**
 * Net worth from a list of accounts (in-memory shape). Every account is counted once, on one side.
 * Returns dollars (worked out in cents):
 *   op, sav, inv, sup, prop, other, debt  per-type totals (op…debt keep their old meanings)
 *   cash, long, assets, liabilities (= debt), net
 *   est        estimated values included in the totals
 *   blank      ids of accounts with no value yet (not counted, and not $0)
 *   uncounted  ids of accounts with a type this app doesn't know (not counted, and said so)
 *   complete   true when nothing was left out
 *   equity     { [propertyId]: { value, owed, equity, mortgages: [ids], missing: [mortgage ids with no amount] } }
 */
export function netWorth(accounts) {
  const L = accounts || [];
  const c = { Operating: 0, Savings: 0, Investment: 0, Super: 0, Property: 0, Asset: 0, Debt: 0 };
  let est = 0;
  const blankIds = [], uncounted = [];
  for (const a of L) {
    if (!a) continue;
    if (sideOf(a.type) === "unknown") { uncounted.push(a.id); continue; }
    const v = toCents(a.balance);
    if (v === null) { blankIds.push(a.id); continue; }
    c[a.type] += v;
    if (a.est === true && sideOf(a.type) === "asset") est += v;
  }
  const assets = c.Operating + c.Savings + c.Investment + c.Super + c.Property + c.Asset;
  const d = x => fromCents(x);
  const out = {
    op: d(c.Operating), sav: d(c.Savings), inv: d(c.Investment), sup: d(c.Super), prop: d(c.Property), other: d(c.Asset), debt: d(c.Debt),
    cash: d(c.Operating + c.Savings), long: d(c.Investment + c.Super),
    assets: d(assets), liabilities: d(c.Debt), net: d(assets - c.Debt), est: d(est),
    blank: blankIds, uncounted, complete: !blankIds.length && !uncounted.length,
    equity: equityOf(L),
  };
  return out;
}

/** The mortgages linked to each property, and its equity (value − linked balances). Equity is
    derived: shown, never added to a total. A link to something that isn't a property in this budget
    (it was deleted, maybe on another phone) is ignored, not removed. */
export function equityOf(accounts) {
  const L = accounts || [], out = {};
  for (const p of L.filter(isProperty)) {
    const ms = L.filter(m => isMortgage(m) && m.property === p.id);
    const value = toCents(p.balance);
    const owed = ms.reduce((s, m) => s + (toCents(m.balance) || 0), 0);
    out[p.id] = { value: value === null ? null : fromCents(value), owed: fromCents(owed), equity: value === null ? null : fromCents(value - owed),
      mortgages: ms.map(m => m.id), missing: ms.filter(m => toCents(m.balance) === null).map(m => m.id) };
  }
  return out;
}
/** The property a mortgage is linked to, or null (not linked, or the link points nowhere). */
export const linkedProperty = (accounts, m) => (isMortgage(m) && m.property && (accounts || []).find(p => p.id === m.property && isProperty(p))) || null;

/* ---------- valuations ---------- */
/** True when an estimated value hasn't been updated for over 12 months (a quiet "Update value" hint). */
export function valuationDue(a, today = new Date()) {
  if (!a || a.est !== true || blank(a.balance)) return false;
  const d = parseDate(a.valued);
  return !!d && daysBetween(d, today) > 365;
}
