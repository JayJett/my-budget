/* Phase 13C.3 Stage B: categories, the cents-based net-worth calculation, property links, the lazy
   format-5 upgrade, snapshots and history notes. Synthetic households only (tests/wealth-fixtures.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { netWorth, equityOf, categoryOf, sideOf, CATEGORIES, KINDS, toCents, roundCents, amountProblem, needsWealthFormat, linkedProperty, valuationDue, V4_TYPES, groupOf, isMortgage } from "../js/model/wealth.js";
import { compute } from "../js/model/calc.js";
import { VERSION, FORMAT_BASE, FORMAT_WEALTH, toStored, fromStored, formatFor, normalise, isCurrentFormat, isNewerFormat, blankBudget } from "../js/model/schema.js";
import { migrate } from "../js/model/migrate.js";
import { diff, applyOps } from "../js/sync/ops.js";
import { summarize, summarizeSnapshot, compare, progressNotes, recordedChanges, trendPoints } from "../js/model/snapshots.js";
import { destAccounts, DEST_TYPES } from "../js/model/payday.js";
import { RICH_V3, LIVE_V3, TODAY } from "./fixtures.js";
import { HOUSEHOLDS, EXPECT } from "./wealth-fixtures.js";

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.0001, `${msg}: ${a} ≠ ${b}`);

test("every category maps to exactly one type, one side and one screen group; ids and (type, kind) pairs are unique", () => {
  assert.equal(new Set(CATEGORIES.map(c => c.id)).size, CATEGORIES.length);
  assert.equal(new Set(CATEGORIES.map(c => `${c.type}/${c.kind}`)).size, CATEGORIES.length);
  for (const c of CATEGORIES) {
    assert.notEqual(sideOf(c.type), "unknown", c.id);
    assert.ok(groupOf(c.type), c.id);
    assert.equal(categoryOf({ type: c.type, kind: c.kind ?? undefined }).id, c.id);
  }
  assert.deepEqual(CATEGORIES.filter(c => sideOf(c.type) === "liability").map(c => c.label),
    ["Home mortgage", "Investment property mortgage", "Student loan", "Personal loan", "Credit card", "Vehicle finance", "Buy now, pay later", "Other debt"]);
  assert.deepEqual(CATEGORIES.filter(c => sideOf(c.type) === "asset").map(c => c.label),
    ["Everyday", "Savings", "Term deposit", "Shares and ETFs", "Managed fund", "KiwiSaver or super", "Home", "Investment property", "Vehicle", "Business", "Other asset"]);
});

test("accounts from before 13C.3 keep their meaning exactly: no kind needed, nothing converted", () => {
  assert.deepEqual(V4_TYPES.map(t => categoryOf({ type: t }).label), ["Everyday", "Savings", "Shares and ETFs", "KiwiSaver or super", "Other debt"]);
  assert.equal(categoryOf({ type: "Debt", kind: "nonsense" }).id, "otherDebt", "a kind that doesn't fit reads as the type's default");
  assert.equal(categoryOf({ type: "Savings", kind: "student" }).id, "savings");
  assert.equal(categoryOf({ type: "Crypto" }), null, "an unknown type has no category (and isn't counted)");
  assert.deepEqual(KINDS.Operating, []);
});

for (const [name, make] of Object.entries(HOUSEHOLDS)) {
  test(`net worth for a synthetic household: ${name}`, () => {
    const S = make(), E = EXPECT[name], W = netWorth(S.nw.accounts);
    close(W.assets, E.assets, "assets"); close(W.debt, E.debt, "liabilities"); close(W.net, E.net, "net worth"); close(W.est, E.est, "estimated");
    close(W.assets - W.liabilities, W.net, "net = assets − liabilities");
    assert.equal(W.complete, E.complete);
    if (E.blank) assert.deepEqual(W.blank, E.blank);
    if (E.uncounted) assert.deepEqual(W.uncounted, E.uncounted);
    for (const [pid, eq] of Object.entries(E.equity || {})) assert.equal(W.equity[pid].equity === null ? null : Math.round(W.equity[pid].equity * 100) / 100, eq, `equity of ${pid}`);
    // the app's own figures come from the same calculation
    const C = compute(S, TODAY);
    close(C.nw.net, E.net, "compute()"); assert.equal(C.nw.complete, E.complete);
    // equity is never part of the totals: assets are the plain sum of asset balances
    const plain = S.nw.accounts.filter(a => sideOf(a.type) === "asset" && typeof a.balance === "number").reduce((s, a) => s + Math.round(a.balance * 100), 0) / 100;
    close(W.assets, plain, "no double counting");
  });
}

test("blank is not zero: a known $0 counts (and is complete), a blank value is left out and named", () => {
  const W = netWorth([{ id: "a", type: "Savings", balance: 0 }, { id: "b", type: "Debt", balance: 0 }]);
  assert.equal(W.net, 0); assert.equal(W.complete, true); assert.deepEqual(W.blank, []);
  const B = netWorth([{ id: "a", type: "Savings", balance: null }, { id: "b", type: "Savings" }, { id: "c", type: "Savings", balance: "" }]);
  assert.equal(B.net, 0); assert.equal(B.complete, false); assert.deepEqual(B.blank, ["a", "b", "c"]);
  // a non-number never counted before (n() read it as 0); now it reads as "no value", so the total is the same and it's flagged
  const T = netWorth([{ id: "a", type: "Savings", balance: "500" }, { id: "b", type: "Savings", balance: 10 }]);
  assert.equal(T.net, 10); assert.deepEqual(T.blank, ["a"]);
});

test("whole cents: decimals never drift, large and small amounts add exactly", () => {
  const W = netWorth([{ id: "a", type: "Savings", balance: 0.1 }, { id: "b", type: "Savings", balance: 0.2 }]);
  assert.equal(W.net, 0.3);
  const L = Array.from({ length: 1000 }, (_, i) => ({ id: "x" + i, type: "Operating", balance: 0.01 }));
  assert.equal(netWorth(L).assets, 10);
  assert.equal(netWorth([{ id: "h", type: "Property", balance: 1234567.89 }, { id: "c", type: "Operating", balance: 3.18 }, { id: "d", type: "Debt", balance: 999999.99 }]).net, 234571.08);
  assert.equal(toCents(2450.5), 245050); assert.equal(toCents(null), null);
  assert.equal(roundCents(1.005 + 0.0000001), 1.01); assert.equal(roundCents("12.345"), 12.35); assert.equal(roundCents(""), null);
});

test("amount rules: 0 to $100 million, debts entered as positive numbers", () => {
  assert.equal(amountProblem(null), ""); assert.equal(amountProblem(0), ""); assert.equal(amountProblem(100000000), "");
  assert.match(amountProblem(-5, "Debt"), /positive/); assert.match(amountProblem(-5, "Savings"), /0 or more/);
  assert.match(amountProblem(100000000.01), /100 million/); assert.match(amountProblem("abc"), /number/);
});

test("existing negative balances are added up exactly as before (no reinterpretation)", () => {
  const W = netWorth([{ id: "a", type: "Operating", balance: -120.5 }, { id: "b", type: "Debt", balance: -10 }]);
  assert.equal(W.assets, -120.5); assert.equal(W.debt, -10); assert.equal(W.net, -110.5);
});

test("property links: many mortgages to one property, broken links ignored (never removed), unlinked debt still counts", () => {
  const S = HOUSEHOLDS.investor(), L = S.nw.accounts;
  assert.deepEqual(equityOf(L).r1.mortgages, ["m2", "m3"]);
  assert.equal(linkedProperty(L, L.find(a => a.id === "m4")), null);
  assert.equal(netWorth(L).debt, 890000.5, "the unlinked top-up still counts in what's owed");
  // the property is deleted (maybe on another phone): the mortgage still counts, its link is ignored, the field is kept
  const gone = L.filter(a => a.id !== "h1");
  assert.equal(linkedProperty(gone, gone.find(a => a.id === "m1")), null);
  assert.equal(gone.find(a => a.id === "m1").property, "h1");
  assert.equal(netWorth(gone).debt, 890000.5);
  // a link only counts from a mortgage to a property
  assert.equal(equityOf([{ id: "p", type: "Property", balance: 100 }, { id: "c", type: "Debt", kind: "card", property: "p", balance: 50 }]).p.equity, 100);
  // a linked mortgage with no amount is named, not guessed
  const e = equityOf([{ id: "p", type: "Property", balance: 500 }, { id: "m", type: "Debt", kind: "mortgage", property: "p", balance: null }]).p;
  assert.deepEqual(e.missing, ["m"]); assert.equal(e.equity, 500);
  assert.equal(isMortgage({ type: "Debt", kind: "rentalMortgage" }), true);
});

test("a shared home is one record: the household total counts it once, whoever it belongs to", () => {
  const S = HOUSEHOLDS.couple();
  assert.equal(S.nw.accounts.filter(a => a.type === "Property").length, 1);
  assert.equal(netWorth(S.nw.accounts).prop, 780000);
  // ownership is a label only: changing it changes no total
  const T = HOUSEHOLDS.couple(); T.nw.accounts.forEach(a => { a.owner = null; });
  assert.equal(netWorth(T.nw.accounts).net, netWorth(S.nw.accounts).net);
});

test("estimated values: tagged, totalled, and flagged for review after 12 months (never changed)", () => {
  const h = { id: "h", type: "Property", balance: 700000, est: true, valued: "2025-11-01" };
  assert.equal(valuationDue(h, new Date(2026, 11, 6)), true);
  assert.equal(valuationDue({ ...h, valued: "2026-01-01" }, new Date(2026, 11, 6)), false);
  assert.equal(valuationDue({ ...h, est: false }, new Date(2026, 11, 6)), false, "a known value isn't an estimate");
  assert.equal(valuationDue({ ...h, valued: "" }, new Date(2026, 11, 6)), false);
  assert.equal(netWorth([h, { id: "s", type: "Savings", balance: 5 }]).est, 700000);
});

/* ---------- format ---------- */
test("format 5 is needed only once something new is used; it's written in the same save; never lower", () => {
  assert.equal(VERSION, 5); assert.equal(FORMAT_BASE, 4); assert.equal(FORMAT_WEALTH, 5);
  const S = migrate(toStored(blankBudget({ name: "Ana" })));
  assert.equal(S.version, 4);
  S.nw.accounts.push({ id: "s1", name: "Savings", type: "Savings", balance: 10, owner: null, pos: 1 });
  assert.equal(toStored(S).version, 4, "a plain savings account stays format 4");
  const base = toStored(S);
  S.nw.accounts.push({ id: "h1", name: "Home", type: "Property", balance: 500000, owner: null, pos: 2, kind: "home", est: true });
  const ops = diff(base, toStored(S));
  assert.deepEqual(ops.map(o => o.path.join(".")).sort(), ["nw.accounts.h1", "version"], "the account and the format go in ONE save");
  assert.equal(ops.find(o => o.path[0] === "version").value, 5);
  // removing it again doesn't lower the format
  S.nw.accounts.pop();
  assert.equal(toStored(S).version, 5);
  // each new field alone needs format 5
  for (const f of [{ kind: "student" }, { est: true }, { valued: "2026-01-01" }, { property: "h1" }]) assert.equal(needsWealthFormat({ nw: { accounts: [{ type: "Debt", ...f }] } }), true, JSON.stringify(f));
  assert.equal(needsWealthFormat({ nw: { accounts: [{ type: "Debt", kind: null, est: undefined }] } }), false);
  assert.equal(needsWealthFormat({ nw: { accounts: { a: { type: "Asset" } } } }), true, "works on the stored (keyed) shape too");
});

test("a saved format-4 document can't carry format-5 data: whatever path builds it, the stored copy says 5", () => {
  for (const name of ["homeowner", "investor", "couple", "student", "blanks"]) assert.equal(toStored(HOUSEHOLDS[name]()).version, 5, name);
  for (const name of ["everydayOnly", "savingsKiwi"]) assert.equal(toStored(HOUSEHOLDS[name]()).version, 4, name);
  // a v4 document that somehow holds format-5 data (an undo made outside the app) reads as 5
  const odd = toStored(HOUSEHOLDS.homeowner()); odd.version = 4;
  assert.equal(fromStored(odd).version, 5); assert.equal(formatFor(odd), 5);
});

test("formats 4 and 5 are both current (no whole-budget upgrade); 6 is newer; v3 still converts to 4", () => {
  assert.equal(isCurrentFormat({ version: 4, people: {} }), true);
  assert.equal(isCurrentFormat({ version: 5, people: {} }), true);
  assert.equal(isCurrentFormat({ version: 5, people: [] }), false, "a backup file's array shape is converted");
  assert.equal(isCurrentFormat({ version: 3 }), false);
  assert.equal(isNewerFormat({ version: 6 }), true);
  assert.equal(migrate(RICH_V3).version, 4); assert.equal(migrate(LIVE_V3).version, 4);
});

test("unknown fields and new-format fields survive load and save byte for byte", () => {
  const doc = toStored(HOUSEHOLDS.couple());
  doc.nw.accounts.h1.surveyor = "kept"; doc.future = { x: 1 }; doc.nw.accounts.m1.lender = { name: "Bank" };
  const back = toStored(fromStored(doc));
  assert.deepEqual(back, doc);
  assert.deepEqual(diff(doc, back), []);
  // a format-4 budget with nothing new round-trips exactly too (no stray version write)
  const v4 = toStored(HOUSEHOLDS.savingsKiwi()); v4.nw.accounts.s1.bankRef = "abc";
  assert.deepEqual(diff(v4, toStored(fromStored(v4))), []);
  assert.deepEqual(normalise(fromStored(v4)), fromStored(v4), "normalise is idempotent");
});

test("concurrent edits: two people's ops on different accounts both survive, and the format only goes up", () => {
  const start = toStored(HOUSEHOLDS.savingsKiwi());
  const a = fromStored(start), b = fromStored(start);
  a.nw.accounts.push({ id: "h1", name: "Home", type: "Property", balance: 600000, owner: null, pos: 9, kind: "home", est: true });
  b.nw.accounts.find(x => x.id === "s1").balance = 5000;
  const opsA = diff(start, toStored(a)), opsB = diff(start, toStored(b));
  assert.deepEqual(opsB, [{ op: "set", path: ["nw", "accounts", "s1", "balance"], value: 5000 }], "B (still format 4 in memory) sends no version");
  for (const order of [[opsA, opsB], [opsB, opsA]]) {
    const end = applyOps(applyOps(start, order[0]), order[1]);
    assert.equal(end.version, 5); assert.equal(end.nw.accounts.h1.balance, 600000); assert.equal(end.nw.accounts.s1.balance, 5000);
  }
});

/* ---------- existing figures don't move ---------- */
test("the existing budgets' net worth, cash, investments, super and debt figures are unchanged", () => {
  for (const src of [RICH_V3, LIVE_V3]) {
    const S = migrate(src), C = compute(S, TODAY);
    const old = t => S.nw.accounts.filter(a => a.type === t).reduce((s, a) => s + (typeof a.balance === "number" ? a.balance : 0), 0);
    close(C.nw.op, old("Operating"), "op"); close(C.nw.sav, old("Savings"), "sav"); close(C.nw.inv, old("Investment"), "inv"); close(C.nw.sup, old("Super"), "sup"); close(C.nw.debt, old("Debt"), "debt");
    close(C.nw.net, old("Operating") + old("Savings") + old("Investment") + old("Super") - old("Debt"), "net");
    close(C.inv.start, old("Investment"), "the forecast still starts from Investment accounts only");
  }
});

test("the investment forecast never includes KiwiSaver, term deposits, property, vehicles or a business", () => {
  const C = compute(HOUSEHOLDS.couple(), TODAY);
  assert.equal(C.inv.start, 0);
  const D = compute(HOUSEHOLDS.investor(), TODAY);
  assert.equal(D.inv.start, 20000.01, "shares + managed fund only");
});

test("adding assets or liabilities never changes the payday plan; term deposits aren't offered as somewhere to send pay", () => {
  const S = HOUSEHOLDS.savingsKiwi(), before = compute(S, TODAY);
  S.nw.accounts.push({ id: "h1", name: "Home", type: "Property", balance: 600000, kind: "home", est: true, pos: 9 }, { id: "m1", name: "Loan", type: "Debt", kind: "mortgage", property: "h1", balance: 400000, pos: 10 },
    { id: "t1", name: "TD", type: "Savings", kind: "term", balance: 1000, pos: 11 });
  const after = compute(S, TODAY);
  assert.deepEqual(after.rows, before.rows); assert.deepEqual(after.pool, before.pool); assert.deepEqual(after.tot, before.tot);
  assert.deepEqual(destAccounts(S).map(a => a.id), ["e1", "s1"]);
  assert.deepEqual(DEST_TYPES, ["Operating", "Savings", "Investment"]);
});

/* ---------- snapshots and history ---------- */
const snap = (id, month, S) => ({ id, month, taken_at: month, kind: "monthly", data: { people: toStored(S).people, nw: toStored(S).nw, goals: toStored(S).goals } });

test("historical snapshots give exactly the totals they always did (they only hold the five original types)", () => {
  const S = migrate(RICH_V3), sn = snap(1, "2026-01-01", S), sum = summarizeSnapshot(sn);
  const old = t => S.nw.accounts.filter(a => a.type === t).reduce((s, a) => s + (typeof a.balance === "number" ? a.balance : 0), 0);
  close(sum.netWorth, old("Operating") + old("Savings") + old("Investment") + old("Super") - old("Debt"), "net");
  assert.equal(sum.property, 0); assert.equal(sum.otherAssets, 0);
  const frozen = JSON.stringify(sn); summarizeSnapshot(sn); assert.equal(JSON.stringify(sn), frozen, "never changed by reading it");
  // a snapshot (no version stored) with property in it is counted like the Wealth tab counts it
  close(summarizeSnapshot(snap(2, "2026-02-01", HOUSEHOLDS.couple())).netWorth, EXPECT.couple.net, "new snapshot");
});

test("compare shows Property and Other assets only when either side has them", () => {
  const then = summarize(HOUSEHOLDS.savingsKiwi()), now = summarize(HOUSEHOLDS.couple());
  assert.deepEqual(compare(then, then).filter(r => r.kind !== "account" && r.kind !== "goal").map(r => r.label), ["Net worth", "Cash (everyday + savings)", "Investments", "KiwiSaver / super", "Debt"]);
  const rows = compare(then, now).filter(r => r.kind !== "account" && r.kind !== "goal").map(r => r.label);
  assert.deepEqual(rows, ["Net worth", "Cash (everyday + savings)", "Investments", "KiwiSaver / super", "Property", "Other assets", "Debt"]);
});

test("Progress explains newly recorded accounts and changed estimates, and never claims a cause it can't see", () => {
  const before = HOUSEHOLDS.savingsKiwi();
  const now = HOUSEHOLDS.savingsKiwi();
  now.nw.accounts.push({ id: "h1", name: "Our home", type: "Property", balance: 700000, kind: "home", est: true, pos: 9 }, { id: "m1", name: "Home loan", type: "Debt", kind: "mortgage", property: "h1", balance: 450000, pos: 10 });
  now.nw.accounts.find(a => a.id === "s1").balance = 4700.5; // a real balance change: no explanation is invented for it
  const pts = trendPoints([snap(1, "2026-11-01", before)], now, new Date(2026, 11, 6));
  const notes = progressNotes(pts, new Date(2026, 11, 6));
  assert.ok(notes.some(t => /Net worth is up \$250,500 since/.test(t)), notes.join(" | "));
  assert.ok(notes.includes("Since Nov 2026 you added Our home ($700,000) and Home loan (owing $450,000). That’s part of the change, not growth."), notes.join(" | "));
  assert.ok(!notes.some(t => /Rainy day|grew|interest|market/i.test(t)), "nothing said about why Rainy day moved");
  assert.ok(!notes.some(t => /paid .* off/.test(t)));
  // a revaluation is named as a change to an estimate
  const later = structuredClone(now); later.nw.accounts.find(a => a.id === "h1").balance = 720000;
  const n2 = progressNotes(trendPoints([snap(1, "2026-11-01", now)], later, new Date(2026, 11, 6)), new Date(2026, 11, 6));
  assert.ok(n2.includes("The estimated value of Our home was changed from $700,000 to $720,000."), n2.join(" | "));
  // deleting a debt isn't "paying it off"
  const paid = structuredClone(before); paid.nw.accounts.push({ id: "d1", name: "Card", type: "Debt", kind: "card", balance: 900, pos: 9 });
  const n3 = progressNotes(trendPoints([snap(1, "2026-11-01", paid)], before, new Date(2026, 11, 6)), new Date(2026, 11, 6));
  assert.ok(!n3.some(t => /paid .* off/.test(t)), n3.join(" | ")); assert.ok(n3.some(t => /you removed Card/.test(t)));
  assert.deepEqual(recordedChanges(summarize(before), summarize(before)), { added: [], removed: [], revalued: [], removedDebt: false });
});

test("Undo is never offered for the change that raised the format (restore stays available)", async () => {
  const { raisesFormat } = await import("../js/model/history.js");
  assert.equal(raisesFormat({ changes: [{ p: ["nw", "accounts", "h1"], n: {} }, { p: ["version"], o: 4, n: 5 }] }), true);
  assert.equal(raisesFormat({ changes: [{ p: ["note"], o: "", n: "x" }] }), false);
  assert.equal(raisesFormat({ changes: [{ p: ["version"], n: 4 }] }), false, "the budget's set-up entry (no old version) is handled as before");
  assert.equal(raisesFormat({ changes: [{ p: ["version"], o: 5, n: 5 }] }), false);
  assert.equal(raisesFormat(null), false);
});

test("a mortgage whose property is gone (e.g. that property was undone) is simply unlinked and still counted as a debt", () => {
  const A = [{ id: "m1", name: "Home loan", type: "Debt", kind: "mortgage", property: "h1", balance: 450000 },
             { id: "s1", name: "Savings", type: "Savings", balance: 1000 }];
  assert.equal(linkedProperty(A, A[0]), null);
  assert.deepEqual(equityOf(A), {});
  assert.equal(netWorth(A).net, -449000);
});
