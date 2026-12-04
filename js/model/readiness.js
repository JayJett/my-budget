/* Phase 13B (M1): is the plan ready for payday? Nothing is worked out again here: every fact comes from
   the existing models (planStatus and paydayPlan for pay, coverage for expenses), so Home, Budget,
   Expenses and the Payday Playbook always agree. No page code; tested on its own (tests/readiness.test.js).

   Three different money situations stay separate, and are never added together:
   - pay with no plan yet, or a plan bigger than the pay       ("left" / "over")
   - the bills allocation is smaller than the entered expenses  ("short"), or has no budget ("nobudget")
   - allocations with nowhere to send the money on payday       ("dest")
   Expenses that haven't been entered yet don't stop a plan being ready: that's an optional next step. */
import { planStatus } from "./home.js";
import { coverage } from "./intelligence.js";
import { paydayPlan, earners } from "./payday.js";
import { saidNone } from "./schema.js";

/**
 * The household's readiness (pid null), or one person's (pid set; uses that person's own payday plan).
 * Returns { ready, items: [{ id, ... }], optional: [{ id }] }. Amounts are per year for the household,
 * and in cents of that person's payday for one person.
 */
export function readiness(S, C, today, pid = null) {
  const E = earners(S);
  if (!E.length) return { ready: false, items: [{ id: "pay" }], optional: [] };
  const items = [];
  if (pid) {
    const P = paydayPlan(S, pid, today);
    if (P.status === "nopay") return { ready: false, items: [{ id: "pay", person: pid }], optional: [] };
    if (P.status === "over") items.push({ id: "over", pct: P.overPct, person: pid });
    else if (P.leftC > 0) items.push({ id: "left", cents: P.leftC, person: pid });
  } else {
    const st = planStatus(C);
    if (st.k === "over") items.push({ id: "over", amount: st.over });
    else if (st.k === "left") items.push({ id: "left", amount: st.left });
  }
  const cv = coverage(S, C);
  if (cv.state === "short") items.push({ id: "short", amount: cv.short, allocation: cv.allocation });
  else if (cv.state === "nobudget") items.push({ id: "nobudget", allocation: cv.allocation });
  // allocations that get some of this pay but have nowhere to go yet
  const missing = new Set();
  for (const p of pid ? E.filter(x => x.id === pid) : E) {
    const P = paydayPlan(S, p.id, today);
    if (P.status !== "over") P.lines.filter(l => !l.dest).forEach(l => missing.add(l.id));
  }
  if (missing.size) items.push({ id: "dest", count: missing.size, ids: [...missing] });
  return { ready: !items.length, items, optional: cv.state === "none" && !saidNone(S, "bills") ? [{ id: "expenses" }] : [] };
}
