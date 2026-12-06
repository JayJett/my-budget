/* Phase 13C.1: the setup guide's model (js/model/setup.js). The plan is built around the bills and always
   covers them; nothing is invented; the same draft always builds the same budget; a truthful "none" is
   remembered and quietens the matching to-dos. */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/model/setup.js";
import { compute } from "../js/model/calc.js";
import { coverage, insights } from "../js/model/intelligence.js";
import { readiness } from "../js/model/readiness.js";
import { toStored, fromStored, saidNone, VERSION, FORMAT_BASE } from "../js/model/schema.js";

const TODAY = new Date(2026, 11, 4), T = "2026-12-04";
const bill = (name, amount, period, id = name.toLowerCase().replace(/\W/g, "")) => ({ id, key: "", name, type: "Fixed", amount, period });
function sam() {
  const D = M.newDraft({ mode: "solo", me: "Sam" });
  Object.assign(D.people[0], { pay: 2400, freq: "fortnightly", payday: "2026-11-26" });
  D.bills = [bill("Rent", 520, "Week"), bill("Groceries", 180, "Week"), bill("Electricity", 160, "Month"), bill("Internet", 75, "Month"),
    bill("Mobile", 40, "Month"), bill("Car insurance", 55, "Month"), bill("Car rego", 110, "Year"), bill("Streaming", 25, "Month")];
  D.accounts = [{ id: "a1", name: "Everyday", type: "Operating", balance: 1240 }, { id: "a2", name: "Online saver", type: "Savings", balance: null },
    { id: "a3", name: "Fund", type: "Investment", balance: 2300 }, { id: "a4", name: "Card", type: "Debt", balance: 640 }];
  return D;
}
const close = (a, b, eps = 0.005) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

describe("bills: every period turned into a year the same way as the rest of the app", () => {
  test("weekly ×52, fortnightly ×26, monthly ×12, yearly ×1", () => {
    assert.equal(M.billPerYear(bill("a", 10, "Week")), 520);
    assert.equal(M.billPerYear(bill("a", 10, "Fortnight")), 260);
    assert.equal(M.billPerYear(bill("a", 10, "Month")), 120);
    assert.equal(M.billPerYear(bill("a", 110, "Year")), 110);
  });
  test("a bill with no amount counts as nothing (it's a to-do, not $0)", () => {
    assert.equal(M.billPerYear(bill("a", null, "Month")), 0);
    assert.equal(M.billPerYear(bill("a", "", "Month")), 0);
  });
  test("Sam's bills: $40,770 a year, $1,568.08 a fortnight", () => {
    const D = sam();
    assert.equal(M.billsPerYear(D), 40770);
    close(M.billsPerYear(D) / 26, 1568.08);
  });
  test("ticking 'no regular bills' counts as nothing even if rows were left behind", () => {
    const D = sam(); D.noBills = true;
    assert.equal(M.billsPerYear(D), 0);
  });
});

describe("the suggested plan is built around the bills", () => {
  test("Sam: bills get 66% ($1,584 ≥ $1,568.08), the rest is 10 / 7 / 10 / 7, total 100", () => {
    const { pct, billsOver } = M.suggestPlan(sam());
    assert.deepEqual(pct, { essentials: 66, fun: 10, emergency: 7, goals: 10, invest: 7 });
    assert.equal(billsOver, false);
    assert.equal(M.planTotal(pct), 100);
  });
  test("the money engine agrees: the bills allocation covers the bills, and nothing is over or unplanned", () => {
    const D = sam(); M.suggestPlaces(D, TODAY);
    const S = M.buildFromDraft(D, TODAY), C = compute(S, TODAY), cv = coverage(S, C);
    assert.equal(cv.state, "covered");
    close(cv.budget, 2400 * 26 * 0.66);
    close(cv.planned, 40770);
    assert.ok(cv.diff >= 0);
    close(C.incTotal, 62400); close(C.tot.t, 62400);
  });
  test("whatever the pay and bills, the plan adds to 100 and covers the bills while bills ≤ pay", () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const D = M.newDraft({ mode: rnd() < .5 ? "solo" : "with", me: "A", others: ["B"] });
      D.people.forEach(p => Object.assign(p, { pay: Math.round(300 + rnd() * 5000), freq: M.FREQS[Math.floor(rnd() * 3)], payday: "2026-11-27" }));
      const k = Math.floor(rnd() * 6);
      for (let j = 0; j < k; j++) D.bills.push(bill("b" + j, Math.round(rnd() * 900 * 100) / 100, ["Week", "Fortnight", "Month", "Year"][Math.floor(rnd() * 4)], "b" + j));
      if (!k) D.noBills = true;
      const { pct, billsOver } = M.suggestPlan(D);
      assert.equal(M.planTotal(pct), 100, JSON.stringify(pct));
      assert.ok(Object.values(pct).every(v => Number.isInteger(v) && v >= 0));
      if (billsOver) continue;
      const S = M.buildFromDraft(D, TODAY), C = compute(S, TODAY), cv = coverage(S, C);
      assert.ok(["covered", "even", "none"].includes(cv.state), `${cv.state}: ${cv.budget} vs ${cv.planned}`);
      if (!k) assert.equal(pct.essentials, 0);
    }
  });
  test("no bills: the bills part is 0% and the rest is shared out in the usual proportions", () => {
    const D = sam(); D.bills = []; D.noBills = true;
    const { pct } = M.suggestPlan(D);
    assert.equal(pct.essentials, 0); assert.equal(M.planTotal(pct), 100);
    assert.ok(pct.fun > 0 && pct.emergency > 0 && pct.goals > 0 && pct.invest > 0);
  });
  test("bills more than pay: bills get 100%, and the plan can't be confirmed (it says why)", () => {
    const D = sam(); D.bills.push(bill("Loan", 1500, "Fortnight"));
    const s = M.suggestPlan(D);
    assert.equal(s.billsOver, true); assert.equal(s.pct.essentials, 100);
    M.suggestPlaces(D, TODAY);
    const R = M.planCheck(D, T, TODAY);
    assert.equal(R.ready, false); assert.equal(R.reason, "Your bills are more than your pay");
  });
  test("bills that are an exact whole % aren't rounded up past it", () => {
    const D = M.newDraft({ mode: "solo", me: "A" }); Object.assign(D.people[0], { pay: 1000, freq: "weekly", payday: T });
    D.bills = [bill("Rent", 400, "Week")];
    assert.equal(M.suggestPlan(D).pct.essentials, 40);
  });
  test("your own changes are kept until the pay or bills change, then it's suggested again", () => {
    const D = sam(); D.pct = { essentials: 70, fun: 10, emergency: 5, goals: 10, invest: 5 }; D.basis = M.planBasis(D);
    assert.equal(M.currentPct(D).essentials, 70);
    D.bills[0].amount = 560;
    assert.notEqual(M.currentPct(D).essentials, 70);
  });
  test("lowering the bills part below the bills makes the plan not ready ('doesn't cover your bills')", () => {
    const D = sam(); M.suggestPlaces(D, TODAY); D.dest.ef = { label: "Savings" }; D.dest.jg = { label: "Goals" };
    D.pct = { essentials: 60, fun: 16, emergency: 7, goals: 10, invest: 7 }; D.basis = M.planBasis(D);
    const R = M.planCheck(D, T, TODAY);
    assert.equal(R.ready, false); assert.equal(R.reason, "Your bills part doesn’t cover your bills");
  });
  test("a plan over 100% is never ready", () => {
    const D = sam(); M.suggestPlaces(D, TODAY);
    D.pct = { essentials: 70, fun: 10, emergency: 7, goals: 10, invest: 7 }; D.basis = M.planBasis(D);
    const R = M.planCheck(D, T, TODAY);
    assert.equal(R.ready, false); assert.equal(R.reason, "Your plan adds up to more than your pay");
  });
  test("a plan under 100% is never ready", () => {
    const D = sam(); M.suggestPlaces(D, TODAY);
    D.pct = { essentials: 66, fun: 5, emergency: 7, goals: 10, invest: 7 }; D.basis = M.planBasis(D);
    const R = M.planCheck(D, T, TODAY);
    assert.equal(R.ready, false); assert.equal(R.reason, "Some of your pay doesn’t have a plan yet");
  });
});

describe("where the money goes: only real accounts, never made up", () => {
  test("suggested only when exactly one account fits; transfers vs stays are the Playbook's own", () => {
    const D = sam(); M.suggestPlaces(D, TODAY);
    assert.deepEqual(D.people[0].src, { nw: "a1" });
    assert.deepEqual(D.dest.js, { nw: "a1" }); assert.deepEqual(D.dest.ef, { nw: "a2" }); assert.deepEqual(D.dest.ji, { nw: "a3" });
    const R = M.planCheck(D, T, TODAY);
    assert.equal(R.ready, true, R.reason);
    const P = M.instructions(R.S, D.people[0].id, TODAY);
    assert.deepEqual(P.groups.map(g => [g.kind, g.name, g.cents]), [["keep", "Everyday", 182400], ["move", "Online saver", 40800], ["move", "Fund", 16800]]);
  });
  test("two savings accounts: savings parts are left for you to choose, and the plan isn't ready", () => {
    const D = sam(); D.accounts.push({ id: "a5", name: "Holiday", type: "Savings", balance: 0 });
    M.suggestPlaces(D, TODAY);
    assert.equal(D.dest.ef, undefined); assert.equal(D.dest.jg, undefined);
    const R = M.planCheck(D, T, TODAY);
    assert.equal(R.ready, false); assert.equal(R.reason, "Choose where each part goes");
  });
  test("no accounts at all: nothing is suggested; a named place ('Somewhere else') resolves it", () => {
    const D = sam(); D.accounts = []; D.none = { bank: true, invest: true, debts: true };
    M.suggestPlaces(D, TODAY);
    assert.equal(D.people[0].src, null); assert.deepEqual(D.dest, {});
    assert.equal(M.planCheck(D, T, TODAY).reason, "Choose where your pay goes in");
    D.people[0].src = { label: "ANZ everyday" };
    const S0 = M.buildFromDraft(D, TODAY);
    S0.accounts.filter(a => Object.values(a.split).some(v => v > 0)).forEach(a => { D.dest[a.id] = { label: "Kept in ANZ" }; });
    assert.equal(M.planCheck(D, T, TODAY).ready, true);
  });
  test("a destination pointing at a debt, a missing account or a blank name is never kept", () => {
    const D = sam(); D.people[0].src = { nw: "a4" }; D.dest = { js: { nw: "nope" }, ef: { label: "  " }, ji: { nw: "a3" } };
    const S = M.buildFromDraft(D, TODAY);
    assert.equal(S.people[0].src, undefined);
    assert.equal(S.accounts.find(a => a.id === "js").dest, undefined);
    assert.equal(S.accounts.find(a => a.id === "ef").dest, undefined);
    assert.deepEqual(S.accounts.find(a => a.id === "ji").dest, { nw: "a3" });
  });
});

describe("building the budget", () => {
  test("the same draft always builds exactly the same budget (a retry or refresh can't add anything twice)", () => {
    const D = sam(); M.suggestPlaces(D, TODAY);
    assert.deepEqual(M.buildFromDraft(D, TODAY), M.buildFromDraft(JSON.parse(JSON.stringify(D)), TODAY));
  });
  test("bills, accounts and balances are exactly what was entered; an unknown balance stays unknown", () => {
    const S = M.buildFromDraft(sam(), TODAY);
    assert.deepEqual(S.spend.map(s => [s.id, s.name, s.amount, s.period]), sam().bills.map(b => [b.id, b.name, b.amount, b.period]));
    assert.deepEqual(S.nw.accounts.map(a => [a.id, a.name, a.type, a.balance]), [["a1", "Everyday", "Operating", 1240], ["a2", "Online saver", "Savings", null], ["a3", "Fund", "Investment", 2300], ["a4", "Card", "Debt", 640]]);
    assert.equal(S.nw.reviewed, T);
    assert.equal(S.people[0].name, "Sam"); assert.equal(S.people[0].pay, 2400); assert.equal(S.people[0].payday, "2026-11-26");
  });
  test("no balances entered: Net Worth isn't marked as reviewed", () => {
    const D = sam(); D.accounts.forEach(a => { a.balance = null; });
    assert.ok(!M.buildFromDraft(D, TODAY).nw.reviewed);
  });
  test("a couple: shared accounts keep whose they are; a partner who'll add pay later has no pay or payday made up", () => {
    const D = M.newDraft({ mode: "with", me: "Sam", others: ["Alex"] });
    Object.assign(D.people[0], { pay: 2400, freq: "fortnightly", payday: "2026-11-26" });
    Object.assign(D.people[1], { later: true, pay: 3000, payday: "2026-11-20" }); // typed, then ticked "later": not used
    D.accounts = [{ id: "j1", name: "Joint", type: "Operating", balance: null, owner: null }, { id: "s1", name: "Sam's", type: "Operating", balance: 10, owner: D.people[0].id }];
    D.bills = [bill("Rent", 700, "Week")];
    const S = M.buildFromDraft(D, TODAY);
    assert.equal(S.people.length, 2);
    assert.equal(S.people[1].pay, null); assert.equal(S.people[1].payday, "");
    assert.equal(S.nw.accounts.find(a => a.id === "j1").owner, null);
    assert.equal(S.nw.accounts.find(a => a.id === "s1").owner, D.people[0].id);
    assert.equal(M.incomePerYear(D), 2400 * 26);
    // bills are compared with the pay that's in the plan now: $700/wk of $2,400/fn needs 59%
    assert.equal(M.suggestPlan(D).pct.essentials, 59);
    M.suggestPlaces(D, TODAY);
    assert.deepEqual(D.people[0].src, { nw: "s1" }, "your own everyday account");
    assert.deepEqual(D.dest.js, { nw: "j1" }, "shared bills: the one shared everyday account");
  });
  test("a couple with two paydays: each person's own readiness list", () => {
    const D = M.newDraft({ mode: "with", me: "Sam", others: ["Alex"] });
    Object.assign(D.people[0], { pay: 2400, freq: "fortnightly", payday: "2026-11-26" });
    Object.assign(D.people[1], { pay: 4100, freq: "monthly", payday: "2026-11-15" });
    D.noBills = true; D.none = { bank: true, invest: true, debts: true };
    const R = M.planCheck(D, T, TODAY);
    assert.deepEqual([...new Set(R.items.map(x => x.person))].sort(), [D.people[0].id, D.people[1].id].sort());
  });
  test("the setup record: what was truthfully 'none' (only where nothing was added after all)", () => {
    const D = sam(); D.bills = []; D.noBills = true; D.none = { bank: true, invest: true, debts: false };
    const S = M.buildFromDraft(D, TODAY);
    // bank ticked "none" but accounts of that kind were added too: the accounts win
    assert.deepEqual(S.setup, { completed: T, none: ["bills"] });
    D.accounts = []; D.none = { bank: true, invest: true, debts: true };
    assert.deepEqual(M.buildFromDraft(D, TODAY).setup.none, ["bills", "bank", "invest", "debts"]);
  });
});

describe("step checks", () => {
  test("a fresh draft lists what's missing in each step", () => {
    const D = M.newDraft({});
    assert.ok(M.checkStep(D, 1, T).mode); assert.ok(M.checkStep(D, 1, T)["name.0"]);
    assert.ok(M.checkStep(D, 2, T)["pay.0"]); assert.ok(M.checkStep(D, 3, T).bills);
    assert.deepEqual(Object.keys(M.checkStep(D, 4, T)).sort(), ["sec.bank", "sec.debts", "sec.invest"]);
    assert.equal(M.firstIncomplete(D, T), 1);
  });
  test("Sam's finished draft passes every step", () => {
    const D = sam(); M.suggestPlaces(D, TODAY);
    for (let s = 1; s <= 5; s++) assert.deepEqual(M.checkStep(D, s, T), {}, `step ${s}`);
    assert.equal(M.firstIncomplete(D, T), 6);
  });
  test("a bill picked without an amount isn't counted and must be finished or removed", () => {
    const D = sam(); D.bills.push(bill("Gym", null, "Month", "gym"));
    assert.equal(M.checkStep(D, 3, T)["bill.gym"], "Add an amount, or remove it");
    assert.equal(M.billsPerYear(D), 40770);
  });
  test("a payday in the future, or a partner's missing pay, is caught; 'they'll add it' clears it", () => {
    const D = M.newDraft({ mode: "with", me: "Sam", others: ["Alex"] });
    Object.assign(D.people[0], { pay: 2400, payday: "2026-12-20" });
    const e = M.checkStep(D, 2, T);
    assert.equal(e["payday.0"], "Pick your last payday: today or earlier");
    assert.equal(e["pay.1"], "Add Alex’s take-home pay, or tick that they’ll add it");
    D.people[1].later = true; D.people[0].payday = "2026-11-26";
    assert.deepEqual(M.checkStep(D, 2, T), {});
  });
  test("accounts: a name, a kind, a number 0 or more (or blank for 'don't know'), and no two with the same name", () => {
    const D = sam();
    D.accounts.push({ id: "z", name: "everyday", type: "Savings", balance: null });
    assert.equal(M.checkStep(D, 4, T)["acc.z"], "You already have an account with that name");
    D.accounts.at(-1).name = "Spare"; D.accounts.at(-1).balance = -5;
    assert.match(M.checkStep(D, 4, T)["acc.z"], /0 or more/);
    D.accounts.at(-1).balance = null;
    assert.deepEqual(M.checkStep(D, 4, T), {});
  });
});

describe("the 'none' answers, remembered without a new budget version", () => {
  test("kept through save and load, and old budgets (no record) are unchanged", () => {
    const D = sam(); D.bills = []; D.noBills = true; D.accounts = []; D.none = { bank: true, invest: true, debts: true };
    const stored = toStored(M.buildFromDraft(D, TODAY));
    assert.equal(stored.version, FORMAT_BASE); // (13C.3) a new budget with nothing new-format in it is format 4
    const back = fromStored(stored);
    assert.deepEqual(back.setup.none, ["bills", "bank", "invest", "debts"]);
    assert.equal(fromStored(toStored(M.buildFromDraft(sam(), TODAY))).setup.none.length, 0);
    const old = toStored(M.buildFromDraft(sam(), TODAY)); delete old.setup;
    assert.equal(fromStored(old).setup, undefined);
  });
  test("a damaged record is cleaned up, never trusted", () => {
    const stored = toStored(M.buildFromDraft(sam(), TODAY));
    assert.equal(fromStored({ ...stored, setup: "yes" }).setup, undefined);
    assert.deepEqual(fromStored({ ...stored, setup: { none: ["bills", "bills", "cars", 3], completed: 5 } }).setup, { none: ["bills"], completed: "" });
  });
  test("'no regular bills' quietens the 'add your bills' insight and the optional expenses step", () => {
    const D = sam(); D.bills = []; D.noBills = true; M.suggestPlaces(D, TODAY);
    const S = M.buildFromDraft(D, TODAY), C = compute(S, TODAY);
    assert.ok(saidNone(S, "bills"));
    assert.ok(!insights(S, C).some(i => i.id === "bills"));
    assert.deepEqual(readiness(S, C, TODAY).optional, []);
    delete S.setup;
    assert.ok(insights(S, C).some(i => i.id === "bills"), "without the record, it's still suggested");
    assert.deepEqual(readiness(S, C, TODAY).optional, [{ id: "expenses" }]);
  });
  test("no accounts of any kind: the 'add your accounts' insight is quiet", () => {
    const D = sam(); D.accounts = []; D.none = { bank: true, invest: true, debts: true };
    const S = M.buildFromDraft(D, TODAY), C = compute(S, TODAY);
    assert.ok(!insights(S, C).some(i => i.id === "accounts"));
    S.setup.none = ["bank"];
    assert.ok(insights(S, C).some(i => i.id === "accounts"));
  });
});

describe("Phase 13C.3 (D5): what kind of debt, and a mortgage's home", () => {
  test("a debt's kind is kept; without one nothing changes and the budget stays format 4", () => {
    const D = sam(); let S = M.buildFromDraft(D, TODAY);
    assert.equal(S.nw.accounts.find(a => a.id === "a4").kind, undefined);
    assert.equal(toStored(S).version, FORMAT_BASE);
    D.accounts[3].kind = "card"; S = M.buildFromDraft(D, TODAY);
    assert.equal(S.nw.accounts.find(a => a.id === "a4").kind, "card");
    assert.equal(toStored(S).version, 5);
    D.accounts[3].kind = "made-up"; S = M.buildFromDraft(D, TODAY);
    assert.equal(S.nw.accounts.find(a => a.id === "a4").kind, undefined, "an unknown kind is never stored");
  });
  test("a mortgage with the home's estimated value adds the home, estimated, dated and linked; without it, no home", () => {
    const D = sam(); D.accounts.push({ id: "a5", name: "Home loan", type: "Debt", kind: "mortgage", balance: 412000.5, home: 690000 });
    const S = M.buildFromDraft(D, TODAY), m = S.nw.accounts.find(a => a.id === "a5"), h = S.nw.accounts.find(a => a.id === m.property);
    assert.deepEqual([h.type, h.kind, h.balance, h.est, h.valued, h.name], ["Property", "home", 690000, true, T, "Our home"]);
    const C = compute(S, TODAY);
    assert.equal(C.nw.equity[h.id].equity, 277999.5);
    delete D.accounts[4].home;
    const S2 = M.buildFromDraft(D, TODAY);
    assert.equal(S2.nw.accounts.some(a => a.type === "Property"), false, "never an invented home");
    assert.equal(S2.nw.accounts.find(a => a.id === "a5").property, undefined);
  });
  test("a home value that isn't a number is caught before it's kept", () => {
    const D = sam();
    assert.match(M.accountError(D, { id: "x", name: "Loan", type: "Debt", kind: "mortgage", balance: 1, home: NaN }), /home’s value/);
    assert.match(M.accountError(D, { id: "x", name: "Loan", type: "Debt", kind: "mortgage", balance: 1, home: -5 }), /home’s value/);
    assert.equal(M.accountError(D, { id: "x", name: "Loan", type: "Debt", kind: "mortgage", balance: 1, home: 500000 }), "");
  });
});
