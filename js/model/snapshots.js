/* Snapshots → totals, trends and plain-language notes for the Progress tab.
   No page code here, so it's tested on its own (tests/snapshots.test.js).

   A snapshot (from the budget_snapshots table) looks like
     { id, month: "2026-11-01", kind: "monthly" | "manual", taken_at, taken_by, data: { people, nw, goals } }
   where data is in the stored (keyed) shape. Totals are worked out here with the same rules as
   the Net worth tab, so "then" and "now" always compare like with like. */

import { fromStored, isNewerFormat } from "./schema.js";
import { n, blank, parseDate } from "./util.js";
import { netWorth } from "./wealth.js";
import { money, m0, monthYear, possessive } from "./format.js";

/** Totals for one budget (in-memory shape): the numbers the Progress tab charts.
    (Phase 13C.3) worked out by the same netWorth() as the Wealth tab, so old snapshots (which only ever
    hold the five original types) give exactly the totals they always did, and new ones count property
    and other assets. Snapshots are only read here, never rewritten. */
export function summarize(state) {
  const nw = (state.nw && state.nw.accounts) || [];
  const W = netWorth(nw);
  const names = Object.fromEntries((state.people || []).map(p => [p.id, p.name]));
  const goal = (g, group) => ({ id: g.id, name: g.name || "Unnamed goal", group, saved: n(g.saved), target: blank(g.target) ? null : n(g.target),
    pct: blank(g.target) || !n(g.target) ? null : Math.min(1, n(g.saved) / n(g.target)) });
  const goals = [];
  const G = state.goals || {};
  if (G.ef && (!blank(G.ef.target) || n(G.ef.saved))) goals.push(goal(G.ef, "Emergency fund"));
  (G.joint || []).filter(g => !blank(g.name)).forEach(g => goals.push(goal(g, (state.people || []).length > 1 ? "Joint" : "Goals")));
  Object.entries(G.personal || {}).forEach(([pid, L]) => (L || []).filter(g => !blank(g.name)).forEach(g => goals.push(goal(g, possessive(names[pid] || "Someone")))));
  return {
    cash: W.cash, investments: W.inv, super: W.sup, property: W.prop, otherAssets: W.other, debt: W.debt,
    assets: W.assets, netWorth: W.net, estimated: W.est, complete: W.complete, missing: W.blank.length + W.uncounted.length,
    accounts: nw.filter(a => !blank(a.name)).map(a => ({ id: a.id, name: a.name, type: a.type, balance: n(a.balance), known: typeof a.balance === "number", est: a.est === true })),
    goals, reviewed: (state.nw && state.nw.reviewed) || "",
  };
}

/** Totals for a saved snapshot. */
export const summarizeSnapshot = snap => summarize(fromStored(snap.data || {}));

/** When a snapshot was taken, as a Date (taken_at), falling back to its month. */
const when = s => new Date(s.taken_at || s.month);
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** One point per month (the latest snapshot that month), oldest first, then "Now" from today's budget. */
export function trendPoints(snapshots, state, today = new Date()) {
  const byMonth = new Map();
  // (Phase 13C.2) a snapshot saved in a newer format is left out rather than misread
  [...snapshots].filter(s => !isNewerFormat(s.data)).sort((a, b) => when(a) - when(b)).forEach(s => byMonth.set(s.month ? s.month.slice(0, 7) : monthKey(when(s)), s));
  // The month a snapshot belongs to is the one the database recorded (NZ time), not the device's clock.
  const pts = [...byMonth.values()].map(s => { const m = monthOf(s); return { label: shortMonth(m), date: m, snap: s, ...summarizeSnapshot(s) }; });
  if (state) pts.push({ label: "Now", date: today, now: true, ...summarize(state) });
  return pts;
}
const shortMonth = d => d.toLocaleDateString("en-NZ", { month: "short", year: "2-digit" });
/** The first day of a snapshot's month, as a local date. */
export const monthOf = s => parseDate((s.month || "").slice(0, 10)) || new Date(when(s).getFullYear(), when(s).getMonth(), 1);

/** The snapshot to compare "now" with for "since last month": the latest one from an earlier month. */
export function previousMonthPoint(points, today = new Date()) {
  const thisMonth = monthKey(today);
  const past = points.filter(p => !p.now && p.snap && (p.snap.month || "").slice(0, 7) < thisMonth);
  return past[past.length - 1] || null;
}

/** "up $1,240" / "down $300" / "unchanged". */
export function changeWords(diff) {
  if (Math.abs(diff) < 0.5) return "unchanged";
  return `${diff > 0 ? "up" : "down"} ${m0(Math.abs(diff))}`;
}

/** Plain-language notes for the top of the Progress tab. */
export function progressNotes(points, today = new Date()) {
  const now = points.find(p => p.now), first = points.find(p => !p.now);
  if (!now || !first) return [];
  const prev = previousMonthPoint(points, today);
  const notes = [];
  if (prev) {
    const d = now.netWorth - prev.netWorth;
    notes.push(Math.abs(d) < 0.5 ? `Net worth is unchanged since ${monthYear(prev.date)}.` : `Net worth is ${changeWords(d)} since ${monthYear(prev.date)}.`);
  } else notes.push(`Your first snapshot is your starting point. Next month you’ll see how things have changed.`);
  if (first !== prev && points.filter(p => !p.now).length > 1) {
    const d = now.netWorth - first.netWorth;
    notes.push(`Since ${monthYear(first.date)}, it’s ${changeWords(d)}.`);
  }
  if (prev && Math.abs(now.debt - prev.debt) >= 0.5 && now.debt < prev.debt && !recordedChanges(prev, now).removedDebt) notes.push(`You’ve paid ${m0(prev.debt - now.debt)} off your debts since ${monthYear(prev.date)}.`);
  if (prev) notes.push(...recordNotes(prev, now));
  return notes;
}

/* (Phase 13C.3) What the records themselves show changed, so a jump in net worth isn't mistaken for growth.
   Only facts the two pictures prove: an account that's new or gone (by id), and an estimated value that
   was changed. Nothing is said about WHY a known balance moved: the data can't tell us. */
export function recordedChanges(then, now) {
  const ids = L => new Set(L.map(a => a.id));
  const thenIds = ids(then.accounts), nowIds = ids(now.accounts);
  const added = now.accounts.filter(a => !thenIds.has(a.id) && a.known);
  const removed = then.accounts.filter(a => !nowIds.has(a.id) && a.known);
  const revalued = now.accounts.filter(a => a.est && thenIds.has(a.id)).map(a => ({ a, before: then.accounts.find(x => x.id === a.id) }))
    .filter(x => x.before && x.before.known && Math.abs(x.a.balance - x.before.balance) >= 0.5);
  return { added, removed, revalued, removedDebt: removed.some(a => a.type === "Debt") || added.some(a => a.type === "Debt") };
}
const owes = a => a.type === "Debt";
const listNames = L => L.length === 1 ? L[0] : `${L.slice(0, -1).join(", ")} and ${L[L.length - 1]}`;
export function recordNotes(then, now) {
  const { added, removed, revalued } = recordedChanges(then, now), since = monthYear(then.date), out = [];
  if (added.length) out.push(`Since ${since} you added ${listNames(added.map(a => `${a.name} (${owes(a) ? "owing " : ""}${m0(a.balance)})`))}. That’s part of the change, not growth.`);
  if (removed.length) out.push(`Since ${since} you removed ${listNames(removed.map(a => a.name))}.`);
  revalued.forEach(({ a, before }) => out.push(`The estimated value of ${a.name} was changed from ${m0(before.balance)} to ${m0(a.balance)}.`));
  return out;
}

/** A goal's story over time: [{label, saved, target}] plus a one-line note. */
export function goalHistory(points, goalId) {
  const series = points.map(p => { const g = p.goals.find(x => x.id === goalId); return { label: p.label, now: !!p.now, saved: g ? g.saved : null, target: g ? g.target : null }; });
  return series;
}
export function goalNote(goal, points, today = new Date()) {
  const prev = previousMonthPoint(points, today);
  const before = prev && prev.goals.find(g => g.id === goal.id);
  const pct = goal.pct === null ? "" : goal.pct >= 1 ? "Done!" : `${Math.round(goal.pct * 100)}% there`;
  const moved = before ? goal.saved - before.saved : null;
  const change = moved === null ? "" : Math.abs(moved) < 0.5 ? "no change this month" : `${moved > 0 ? "up" : "down"} ${m0(Math.abs(moved))} this month`;
  if (pct === "Done!") return change ? `Done! ${change[0].toUpperCase()}${change.slice(1)}.` : "Done!";
  return [pct, change].filter(Boolean).join(", ");
}

/** Then vs now, row by row, for the compare view. */
export function compare(then, now) {
  const row = (label, a, b, kind = "total") => ({ label, then: a, now: b, diff: (b ?? 0) - (a ?? 0), kind });
  const rows = [
    row("Net worth", then.netWorth, now.netWorth, "big"),
    row("Cash (everyday + savings)", then.cash, now.cash),
    row("Investments", then.investments, now.investments),
    row("KiwiSaver / super", then.super, now.super),
    // (13C.3) only when either picture has any
    ...(Math.abs(then.property || 0) >= 0.005 || Math.abs(now.property || 0) >= 0.005 ? [row("Property", then.property || 0, now.property || 0)] : []),
    ...(Math.abs(then.otherAssets || 0) >= 0.005 || Math.abs(now.otherAssets || 0) >= 0.005 ? [row("Other assets", then.otherAssets || 0, now.otherAssets || 0)] : []),
    row("Debt", then.debt, now.debt, "debt"),
  ];
  const accIds = [...new Set([...then.accounts, ...now.accounts].filter(a => a.type === "Savings").map(a => a.id))];
  accIds.forEach(id => {
    const a = then.accounts.find(x => x.id === id), b = now.accounts.find(x => x.id === id);
    rows.push(row((b || a).name, a ? a.balance : null, b ? b.balance : null, "account"));
  });
  const goalIds = [...new Set([...then.goals, ...now.goals].map(g => g.id))];
  goalIds.forEach(id => {
    const a = then.goals.find(x => x.id === id), b = now.goals.find(x => x.id === id);
    const g = b || a;
    rows.push({ ...row(g.name, a ? a.saved : null, b ? b.saved : null, "goal"), group: g.group, targetThen: a ? a.target : null, targetNow: b ? b.target : null });
  });
  return rows;
}

/** "+$420" / "−$80" / "no change" for the compare view. */
export const diffText = (d, kind) => Math.abs(d) < 0.5 ? "no change" : (d > 0 ? "+" : "−") + money(Math.abs(d)).replace("−", "");
/** Is a change good news? Debt going down is good; everything else going up is good. */
export const isGood = (d, kind) => kind === "debt" ? d < 0 : d > 0;
