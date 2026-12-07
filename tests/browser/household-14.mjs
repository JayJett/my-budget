/* Phase 14A synthetic household "Aroha & Sam" (made-up people). Used for the current-app screenshots
   AND the mockups, so every figure in both is the same and internally consistent.
   Today in every screenshot: Mon 7 Dec 2026. */
export const TODAY = "2026-12-07T09:00:00+13:00";

export function household() {
  const A = "pa", S = "ps";
  const acc = (id, name, type, role, owner, a, s, pos) => ({ id, name, type, role, owner, split: { ...(a != null ? { [A]: a } : {}), ...(s != null ? { [S]: s } : {}) }, pos });
  return {
    version: 4, note: "", viewAs: "fortnight", mode: "shared",
    setup: { completed: "2026-11-02", none: [] },
    people: [
      { id: A, name: "Aroha", colour: "teal", freq: "fortnightly", pay: 2400, payday: "2026-11-26", pos: 1 },
      { id: S, name: "Sam", colour: "coral", freq: "fortnightly", pay: 2100, payday: "2026-12-03", pos: 2 },
    ],
    accounts: [
      acc("js", "Bills & spending", "Joint", "spending", null, 0.40, 0.42, 1),
      acc("ef", "Emergency fund", "Joint", "emergency", null, 0.07, 0.06, 2),
      acc("jg", "Joint goals", "Joint", "goals", null, 0.09, 0.09, 3),
      acc("ji", "Investments", "Investment", "invest", null, 0.08, 0.08, 4),
      acc("as", "Aroha’s spending", "Personal", null, A, 0.21, null, 5),
      acc("ag", "Aroha — Personal Goals", "Personal", "personalGoals", A, 0.08, null, 6),
      acc("ss", "Sam’s spending", "Personal", null, S, null, 0.22, 7),
      acc("sg", "Sam — Personal Goals", "Personal", "personalGoals", S, null, 0.07, 8),
    ],
    spend: [
      { id: "e1", name: "Rent", type: "Fixed", amount: 525, period: "Week", notes: "", due: null, aside: null, pos: 1 },
      { id: "e2", name: "Groceries", type: "Flexible", amount: 160, period: "Week", notes: "", due: null, aside: null, pos: 2 },
      { id: "e3", name: "Power", type: "Fixed", amount: 180, period: "Month", notes: "", due: null, aside: null, pos: 3 },
      { id: "e4", name: "Internet", type: "Fixed", amount: 85, period: "Month", notes: "", due: null, aside: null, pos: 4 },
      { id: "e5", name: "Phones", type: "Fixed", amount: 60, period: "Month", notes: "", due: null, aside: null, pos: 5 },
      { id: "e6", name: "Petrol", type: "Flexible", amount: 70, period: "Week", notes: "", due: null, aside: null, pos: 6 },
      { id: "e7", name: "Streaming", type: "Fixed", amount: 28, period: "Month", notes: "", due: null, aside: null, pos: 7 },
      { id: "e8", name: "Car insurance", type: "Sinking", amount: 1020, period: "Year", notes: "", due: 2, aside: 860, pos: 8 },
      { id: "e9", name: "Car rego", type: "Sinking", amount: 112, period: "Year", notes: "", due: 3, aside: 70, pos: 9 },
    ],
    goals: {
      ef: { id: "ef", name: "Emergency Fund", target: 15000, saved: 9600, account: "Joint savings", deadline: "" },
      joint: [
        { id: "g1", name: "Japan trip", target: 8000, saved: 3400, account: "Joint savings", split: { [A]: 0.6, [S]: 0.6 }, deadline: "2027-09-01", pos: 1 },
        { id: "g2", name: "House deposit", target: 60000, saved: 18400, account: "House deposit saver", split: { [A]: 0.4, [S]: 0.4 }, deadline: "", pos: 2 },
        { id: "g3", name: "New couch", target: 2400, saved: 2400, account: "Joint savings", split: {}, deadline: "", pos: 3 },
      ],
      personal: {
        [A]: [{ id: "g4", name: "Camera", target: 1800, saved: 650, account: "Joint savings", pct: 1, deadline: "", pos: 1 }],
        [S]: [{ id: "g5", name: "Bike", target: 3000, saved: 2100, account: "Joint savings", pct: 1, deadline: "", pos: 1 }],
      },
    },
    nw: { reviewed: "2026-12-01", accounts: [
      { id: "n1", name: "Everyday", type: "Operating", balance: 2340, owner: "", pos: 1 },
      { id: "n2", name: "Joint savings", type: "Savings", balance: 18150, owner: "", pos: 2 },
      { id: "n3", name: "House deposit saver", type: "Savings", balance: 18400, owner: "", pos: 3 },
      { id: "n4", name: "Term deposit", type: "Savings", kind: "term", balance: 10000, owner: "", pos: 4 },
      { id: "n5", name: "Shared ETFs", type: "Investment", balance: 14200, owner: "", pos: 5 },
      { id: "n6", name: "Aroha KiwiSaver", type: "Super", balance: 38500, owner: A, pos: 6 },
      { id: "n7", name: "Sam KiwiSaver", type: "Super", balance: 31200, owner: S, pos: 7 },
      { id: "h1", name: "Our home", type: "Property", kind: "home", balance: 780000, est: true, valued: "2026-10-15", owner: "", pos: 8 },
      { id: "n8", name: "Car", type: "Asset", kind: "vehicle", balance: 14000, est: true, valued: "2026-06-01", owner: "", pos: 9 },
      { id: "m1", name: "Home loan", type: "Debt", kind: "mortgage", property: "h1", balance: 512400, owner: "", pos: 10 },
      { id: "n9", name: "Credit card", type: "Debt", kind: "card", balance: 1150, owner: "", pos: 11 },
      { id: "n10", name: "Student loan", type: "Debt", kind: "student", balance: 8900, owner: S, pos: 12 },
    ] },
    invest: { rate: 0.07, growth: 0.02, fee: 0.0025 },
  };
}
