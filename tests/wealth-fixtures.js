/* Phase 13C.3: synthetic households for the Wealth tests (unit and browser). Every name and figure is
   made up. Each budget is a full in-memory budget (blankBudget + accounts), with the totals worked out
   by hand in EXPECT so the tests check the maths against arithmetic, not against the code. */
import { blankBudget, addPerson } from "../js/model/schema.js";

const acc = (id, name, type, balance, more = {}) => ({ id, name, type, balance, owner: null, pos: 0, ...more });
function budget(name, accounts, { mode = "solo", partner = null } = {}) {
  const S = blankBudget({ name, mode });
  if (partner) { S.mode = "shared"; const p = addPerson(S, { name: partner, id: "p2" }); p.id = "p2"; }
  S.nw.accounts = accounts.map((a, i) => ({ ...a, owner: a.owner === "me" ? S.people[0].id : a.owner, pos: i + 1 }));
  return S;
}

export const HOUSEHOLDS = {
  everydayOnly: () => budget("Ana", [acc("e1", "Everyday", "Operating", 1520.37)]),
  savingsKiwi: () => budget("Ben", [acc("e1", "Everyday", "Operating", 800), acc("s1", "Rainy day", "Savings", 4200.5), acc("k1", "KiwiSaver", "Super", 23110.25)]),
  student: () => budget("Cai", [acc("e1", "Everyday", "Operating", 640.1), acc("d1", "Student loan", "Debt", 31250.4, { kind: "student" })]),
  homeowner: () => budget("Dee", [
    acc("e1", "Everyday", "Operating", 2100), acc("h1", "Our home", "Property", 715000, { kind: "home", est: true, valued: "2026-10-01" }),
    acc("m1", "Home loan", "Debt", 498765.43, { kind: "mortgage", property: "h1" })]),
  investor: () => budget("Eli", [
    acc("e1", "Everyday", "Operating", 5400.99), acc("sh", "Share portfolio", "Investment", 12000), acc("f1", "Growth fund", "Investment", 8000.01, { kind: "fund" }),
    acc("h1", "Home", "Property", 900000, { kind: "home", est: true }), acc("r1", "Flat on Rata St", "Property", 610000, { kind: "rental", est: true }),
    acc("m1", "Home loan", "Debt", 420000, { kind: "mortgage", property: "h1" }), acc("m2", "Rental loan A", "Debt", 300000, { kind: "rentalMortgage", property: "r1" }),
    acc("m3", "Rental loan B", "Debt", 150000.5, { kind: "rentalMortgage", property: "r1" }), acc("m4", "Old top-up", "Debt", 20000, { kind: "mortgage" })]),
  couple: () => budget("Fran", [
    acc("e1", "Joint everyday", "Operating", 3240.18), acc("s1", "Rainy day", "Savings", 8500), acc("t1", "Term deposit", "Savings", 10000, { kind: "term", owner: "me" }),
    acc("k1", "KiwiSaver", "Super", 41200, { owner: "me" }), acc("k2", "KiwiSaver", "Super", 28950, { owner: "p2" }),
    acc("h1", "Our home", "Property", 780000, { kind: "home", est: true, valued: "2026-10-15" }), acc("c1", "Corolla", "Asset", 14000, { kind: "vehicle", est: true }),
    acc("m1", "Home loan", "Debt", 512400, { kind: "mortgage", property: "h1" }), acc("m2", "Top-up loan", "Debt", 38000, { kind: "mortgage", property: "h1" }),
    acc("d1", "Student loan", "Debt", 18200, { kind: "student", owner: "p2" }), acc("d2", "Credit card", "Debt", 1240, { kind: "card", owner: "me" })], { partner: "Gus" }),
  blanks: () => budget("Hana", [
    acc("e1", "Everyday", "Operating", 0), acc("s1", "Savings", "Savings", null), acc("h1", "Bach", "Property", null, { kind: "home", est: true }),
    acc("m1", "Bach loan", "Debt", 250000, { kind: "mortgage", property: "h1" }), acc("x1", "Mystery", "Crypto", 999), acc("d1", "Card", "Debt", 0, { kind: "card" })]),
};

/** Hand-worked totals (dollars). */
export const EXPECT = {
  everydayOnly: { assets: 1520.37, debt: 0, net: 1520.37, est: 0, complete: true },
  savingsKiwi: { assets: 28110.75, debt: 0, net: 28110.75, est: 0, complete: true },
  student: { assets: 640.1, debt: 31250.4, net: -30610.3, est: 0, complete: true },
  homeowner: { assets: 717100, debt: 498765.43, net: 218334.57, est: 715000, complete: true, equity: { h1: 216234.57 } },
  investor: { assets: 1535401, debt: 890000.5, net: 645400.5, est: 1510000, complete: true, equity: { h1: 480000, r1: 159999.5 } },
  couple: { assets: 885890.18, debt: 569840, net: 316050.18, est: 794000, complete: true, equity: { h1: 229600 } },
  blanks: { assets: 0, debt: 250000, net: -250000, est: 0, complete: false, blank: ["s1", "h1"], uncounted: ["x1"], equity: { h1: null } },
};
