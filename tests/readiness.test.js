/* Phase 13B (M1): readiness for payday. Each money situation is its own item and never merged. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readiness } from "../js/model/readiness.js";
import { compute } from "../js/model/calc.js";
import { blankBudget, addPerson } from "../js/model/schema.js";

const T = new Date(2026, 10, 9);
const ids = r => r.items.map(x => x.id);
function solo({ pay = 2000, shares = { spending: 0.5, emergency: 0.2, goals: 0.2, invest: 0.1 }, dest = false, spend = [] } = {}) {
  const S = blankBudget({ name: "Sam", mode: "solo" }), p = S.people[0];
  Object.assign(p, { pay, freq: "fortnightly", payday: "2026-11-11" });
  S.accounts.forEach(a => { if (shares[a.role] != null) a.split[p.id] = shares[a.role]; });
  if (dest) { S.nw.accounts = [{ id: "ev", name: "Everyday", type: "Operating", balance: 0 }]; S.accounts.forEach(a => { a.dest = { nw: "ev" }; }); }
  S.spend = spend;
  return S;
}
const rd = (S, pid = null) => readiness(S, compute(S, T), T, pid);
const exp = (amount, period = "Fortnight") => ({ id: "e" + amount, name: "Rent", type: "Fixed", amount, period, notes: "", due: null, aside: null, pos: 1 });

test("no pay yet: one thing to do, add pay", () => {
  assert.deepEqual(ids(rd(solo({ pay: null }))), ["pay"]);
});

test("fully allocated, every allocation has a destination, expenses covered: ready", () => {
  const r = rd(solo({ dest: true, spend: [exp(600)] }));
  assert.equal(r.ready, true); assert.deepEqual(r.items, []); assert.deepEqual(r.optional, []);
});

test("no expenses entered yet doesn't stop it being ready; it's an optional next step", () => {
  const r = rd(solo({ dest: true }));
  assert.equal(r.ready, true); assert.deepEqual(r.optional.map(x => x.id), ["expenses"]);
});

test("unallocated pay, an expense shortfall and missing destinations are three separate items", () => {
  const S = solo({ shares: { spending: 0.3, emergency: 0.1 }, spend: [exp(900)] });
  const r = rd(S);
  assert.deepEqual(ids(r), ["left", "short", "dest"]);
  const C = compute(S, T);
  assert.ok(Math.abs(r.items[0].amount - 2000 * 26 * 0.6) < 0.01, "left: 60% of pay, per year");
  assert.ok(Math.abs(r.items[1].amount - (900 * 26 - 2000 * 26 * 0.3)) < 0.01, "short: expenses minus the bills allocation, per year");
  assert.equal(r.items[1].allocation.name, "Spending");
  assert.equal(r.items[2].count, 2, "the two allocations that get pay");
  assert.equal(C.pool.spending, 2000 * 26 * 0.3, "(the numbers come from compute, unchanged)");
});

test("an over-allocated plan says so, and doesn't also list destinations (there are no instructions)", () => {
  const S = solo({ shares: { spending: 0.8, emergency: 0.4 } });
  assert.deepEqual(ids(rd(S)), ["over"], "household");
  const mine = rd(S, S.people[0].id);
  assert.deepEqual(ids(mine), ["over"], "that person: over, and no destination item");
  assert.ok(Math.abs(mine.items[0].pct - 0.2) < 1e-9, "20% over their pay");
});

test("expenses with no budget for them", () => {
  const r = rd(solo({ shares: { emergency: 0.5, goals: 0.5 }, dest: true, spend: [exp(300)] }));
  assert.deepEqual(ids(r), ["nobudget"]);
});

test("one person in a couple: their own payday, their own allocations", () => {
  const S = blankBudget({ name: "Jarden", mode: "shared" }); addPerson(S, { name: "Madi" });
  const [j, m] = S.people;
  Object.assign(j, { pay: 2000, freq: "fortnightly", payday: "2026-11-18" }); Object.assign(m, { pay: 4000, freq: "monthly", payday: "2026-11-15" });
  const js = S.accounts.find(a => a.role === "spending"); js.split = { [j.id]: 1, [m.id]: 0.5 };
  S.nw.accounts = [{ id: "jt", name: "Joint", type: "Operating", balance: 0 }]; js.dest = { nw: "jt" };
  const rj = rd(S, j.id), rm = rd(S, m.id);
  assert.equal(rj.ready, true, "Jarden: all of his pay goes to Joint spending, which has a destination");
  assert.deepEqual(ids(rm), ["left"], "Madi: half her pay has no plan yet");
  assert.equal(rm.items[0].cents, 200000, "in cents of her own payday");
  assert.deepEqual(ids(rd(S)), ["left"], "the household as a whole");
});
