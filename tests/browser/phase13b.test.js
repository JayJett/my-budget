/* Phase 13B (M1): ready for payday. The Payday Playbook says what's left before payday (pay with no plan,
   an expense shortfall, allocations with nowhere to go), lets you choose every destination on one screen,
   and needs no "Is this your pay?" in a one-person household. Home's payday card says the same thing.
   Presentation only: every amount comes from the existing models. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored, blankBudget } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, settle, fake } from "./helpers.js";

setup();
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const phone = (w = 390, h = 844) => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true }, clock: new Date(2026, 11, 4, 12) });
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p13b-${name}.png`) });
const budgetOf = page => fake(page, () => window.__fake.budget);
const opsOf = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").flatMap(c => c.args.p_ops));
function solo(f) {
  const S = blankBudget({ name: "Sam", mode: "solo" }), p = S.people[0]; p.pay = 2400; p.payday = "2026-11-26";
  S.accounts.forEach(a => { a.split[p.id] = { spending: .5, emergency: .1, goals: .25, invest: .15 }[a.role]; });
  if (f) f(S, p.id);
  return toStored(S);
}
const members = (meAs = null, others = []) => [{ user_id: "u-me", display_name: "Sam", email: "s@example.com", role: "owner", joined_at: "2026-01-01", person_id: meAs }, ...others];
const hh = (budget, extra = {}) => ({ households: [{ id: "hh-1", name: "Ours", role: "owner", budget, members: members(), ...extra }] });
const openBook = async page => { await page.click(".ho-pay .ho-pb"); await page.waitForSelector("#sheet .pb"); };

test("one person: Home and the Playbook agree on what's left; destinations on one screen; then ready, with a checklist and no 'Is this your pay?'", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(), storage: ALL_DONE, hash: "home", waitFor: "#app .home", init: hh(solo()) });
  await settle(page);
  assert.equal((await page.textContent(".ho-ready > span:not(.ho-ready-ic)")).trim(), "1 thing to finish before payday");
  await openBook(page);
  assert.match(await page.textContent("#sheet .pb-todo"), /1 thing to finish\s*!?4 allocations don’t have a destination/);
  assert.equal(await page.locator("#sheet [data-pb-link]").count(), 0, "no 'Is this your pay?' when it can only be you");
  // the link is made for you, once (the same one 'Yes, this is me' makes)
  await page.waitForFunction(() => window.__fake.rpcCalls.some(c => c.name === "link_budget_person"));
  await shot(page, "solo-todo");
  // every destination on one screen
  await page.click('#sheet .pb-todo [data-pb-setup="on"]'); await page.waitForSelector("#sheet .pb-setup-body");
  assert.equal(await page.locator("#sheet .pd-row").count(), 4, "one row per allocation that gets this pay");
  await shot(page, "solo-setup");
  await fake(page, () => { window.__fake.rpcCalls = []; });
  await page.selectOption('#sheet select[data-pd="src"]', "label");
  await page.fill('#sheet input[data-pd-label="src"]', "Everyday"); await page.locator('#sheet input[data-pd-label="src"]').blur();
  // choosing "a name" puts the cursor in its box, but never pulls you back once you've moved on
  await page.selectOption('#sheet select[data-pd="acc"][data-i="js"]', "label");
  await page.focus('#sheet select[data-pd="acc"][data-i="ef"]'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.i), "ef");
  const names = { js: "Bills account", ef: "Savings", jg: "Goals saver", ji: "Sharesies" };
  for (const [id, label] of Object.entries(names)) {
    await page.selectOption(`#sheet select[data-pd="acc"][data-i="${id}"]`, "label");
    const box = page.locator(`#sheet input[data-pd-label="acc"][data-i="${id}"]`);
    await box.fill(label); await box.blur();
  }
  await page.waitForFunction(() => window.__fake.budget.accounts.ji?.dest?.label === "Sharesies");
  await settle(page);
  const b = await budgetOf(page);
  assert.equal(b.accounts.js.dest.label, "Bills account"); assert.equal(b.accounts.ji.dest.label, "Sharesies");
  assert.equal(Object.values(b.people)[0].src.label, "Everyday");
  assert.ok((await opsOf(page)).every(o => /dest|src/.test(o.path.join("."))), "only destinations changed, never an amount or share");
  assert.equal(await page.isVisible("#undoBtn"), true, "an ordinary budget edit: Undo has it");
  await page.click('#sheet .pb-setup-body .ind-primary[data-pb-setup="off"]');
  await page.waitForSelector("#sheet .pb-ready");
  assert.equal((await page.textContent("#sheet .pb-ready")).trim(), "Ready for payday");
  assert.match(await page.textContent("#sheet .pb"), /Transfer to\s*Bills account\s*\$1,200\.00/);
  await page.waitForSelector("#sheet .pb-check");
  assert.match(await page.textContent("#sheet .pb-progress"), /0 of \d+ marked done/, "the checklist is on, without being asked who you are");
  assert.equal(await page.locator("#sheet [data-pb-link]").count(), 0);
  await shot(page, "solo-ready");
  await page.click('#sheet [data-sheet="close"]');
  assert.equal((await page.textContent(".ho-ready > span:not(.ho-ready-ic)")).trim(), "Ready for payday");
  assert.deepEqual(errors, []); await ctx.close();
});

test("an expense shortfall, unallocated pay and missing destinations are separate items, each with its own fix", { skip }, async () => {
  const budget = solo((S, pid) => {
    S.accounts.find(a => a.role === "invest").split[pid] = 0.05; // 10% of pay with no plan
    S.spend.push({ id: "e1", name: "Rent", type: "Fixed", amount: 1500, period: "Fortnight", notes: "", due: null, aside: null, pos: 1 });
  });
  const { page, errors, ctx } = await open(null, { ...phone(), storage: ALL_DONE, hash: "home", waitFor: "#app .home", init: hh(budget) });
  await settle(page);
  assert.equal((await page.textContent(".ho-ready > span:not(.ho-ready-ic)")).trim(), "3 things to finish before payday");
  await openBook(page);
  const rows = await page.$$eval("#sheet .pb-todo-row", e => e.map(x => [x.dataset.ready, x.querySelector("b").textContent]));
  assert.deepEqual(rows.map(r => r[0]), ["left", "short", "dest"]);
  assert.equal(rows[0][1], "$240 of this pay isn’t allocated yet");
  assert.equal(rows[1][1], "Spending is $300/fn short of your expenses", "the expense allocation's own shortfall, not mixed with unallocated pay");
  await page.click('#sheet [data-ready="short"] .pb-fix'); await page.waitForSelector("#sheet .rb");
  assert.deepEqual(errors, []); await ctx.close();
});

test("a couple: each person's own list; still asks 'Is this your pay?'; a joint allocation can go somewhere different for each person", { skip }, async () => {
  const { page, errors, ctx } = await open(toStored(migrate(RICH_V3)), { ...phone(), storage: ALL_DONE, hash: "home", waitFor: "#app .home" });
  await settle(page);
  await openBook(page);
  assert.equal(await page.locator("#sheet [data-pb-link]").count(), 1, "two people: you say which one you are");
  assert.match(await page.textContent("#sheet .pb-todo"), /allocations don’t have a destination/);
  await page.click('#sheet .pb-todo [data-pb-setup="on"]'); await page.waitForSelector("#sheet .pb-setup-body");
  assert.ok(await page.locator("#sheet .pd-row .pd-each").count() > 0, "Different place for each person, on joint allocations");
  assert.ok(await page.locator("#sheet .pd-row select[data-pd='accp']").count() > 0);
  assert.deepEqual(errors, []); await ctx.close();
});

test("view only: sees what's left, but no ways to change it", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(), storage: ALL_DONE, hash: "home", waitFor: "#app .home", init: { households: [{ id: "hh-1", name: "Ours", role: "viewer", budget: solo(), members: [{ ...members()[0], role: "viewer" }] }] } });
  await settle(page).catch(() => {});
  await openBook(page);
  assert.match(await page.textContent("#sheet .pb-todo"), /4 allocations don’t have a destination/);
  assert.equal(await page.locator("#sheet [data-pb-setup], #sheet .pb-fix").count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});
