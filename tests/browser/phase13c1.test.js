/* Phase 13C.1: the five-step setup (Your budget → Your income → Your bills → Your accounts → Your payday
   plan), required for a new household, built around real bills, saved once, and finishing ready for
   payday. Fake Supabase: no real accounts or households are made. Synthetic people and amounts only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { setup, skip, SHOTS, open, settle, fake } from "./helpers.js";
import { blankBudget, toStored } from "../../js/model/schema.js";

setup();
export const CLOCK = new Date(2026, 11, 4, 12);
const phone = (w = 390, h = 844) => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true }, clock: CLOCK });
const shot = (page, name, full = false) => page.screenshot({ path: join(SHOTS, `p13c1-${name}.png`), fullPage: full });
const budgetOf = page => fake(page, () => window.__fake.budget);
const writes = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").length);
const title = page => page.textContent(".su h1");
const next = page => page.click('.su-foot [data-sa="next"]');
const newUser = (o = {}) => open(null, { ...phone(), init: { households: [], ...(o.init || {}) }, waitFor: "#fHousehold", hash: "", ...o });

/** Step 1 on the create-household screen. */
export async function stepOne(page, { mode = "solo", me = "Sam", them = "Alex" } = {}) {
  await page.check(`#fHousehold input[name="obmode"][value="${mode}"]`);
  await page.fill('#fHousehold [name="me"]', me);
  if (mode === "with") await page.fill('#fHousehold [name="them"]', them);
  await page.click('#fHousehold button[type="submit"]');
  await page.waitForSelector('.su[data-stage="2"]');
}
/** A bill from a chip (or "Something else" when key is ""). */
export async function addBill(page, key, amount, period, name) {
  await page.click(`.su-chips [data-sa="chip"][data-id="${key}"]`);
  await page.waitForSelector(".su-sheet");
  if (name !== undefined) await page.fill('.su-sheet [data-sh="name"]', name);
  await page.fill('.su-sheet [data-sh="amount"]', String(amount));
  if (period) await page.check(`.su-sheet input[name="shper"][value="${period}"]`);
  await page.click('.su-sheet [data-sa="sheet-ok"]');
  await page.waitForSelector(".su-sheet", { state: "detached" });
}
export async function addAccount(page, sec, name, type, balance, owner) {
  await page.click(`.su [data-sa="acc-add"][data-id="${sec}"]`);
  await page.waitForSelector(".su-sheet");
  if (type) await page.check(`.su-sheet input[name="shtype"][value="${type}"]`);
  await page.fill('.su-sheet [data-sh="name"]', name);
  if (balance !== undefined && balance !== null) await page.fill('.su-sheet [data-sh="balance"]', String(balance));
  if (typeof owner === "number") await page.locator('.su-sheet input[name="showner"]').nth(owner).check(); // a person, by position
  else if (owner === "") await page.check('.su-sheet input[name="showner"][value=""]'); // Shared
  await page.click('.su-sheet [data-sa="sheet-ok"]');
  await page.waitForSelector(".su-sheet", { state: "detached" });
}

test("one person, start to finish: bills shape the plan; Confirm saves once; ready for payday; the Playbook agrees", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  assert.equal(await title(page), "Who is this budget for?");
  assert.equal(await page.locator(".su .logo, .ob-brand").count(), 0, "no logo or wordmark");
  await shot(page, "1-budget-empty");
  await page.check('#fHousehold input[name="obmode"][value="solo"]');
  await page.fill('#fHousehold [name="me"]', "Sam");
  assert.equal(await page.inputValue('#fHousehold [name="name"]'), "Sam’s budget");
  await shot(page, "1-budget");
  await page.click('#fHousehold button[type="submit"]');
  await page.waitForSelector('.su[data-stage="2"]');
  assert.equal(await title(page), "Your take-home pay");
  assert.equal((await page.textContent(".su-count")).trim(), "2 of 5");

  // step 2: nothing is filled in for you; Continue says what's missing
  await next(page);
  assert.match(await page.textContent(".su-body"), /Add your take-home pay/);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.su), "pay.0", "the cursor goes to what's missing");
  await page.fill('[data-su="pay.0"]', "2400");
  await page.check('input[name="sufreq0"][value="fortnightly"]');
  await page.fill('[data-su="payday.0"]', "2026-11-26"); await page.locator('[data-su="payday.0"]').blur();
  await page.waitForSelector(".su-note");
  assert.match(await page.textContent(".su-note"), /Next payday: Thursday, 10 December/);
  await shot(page, "2-income");
  await next(page);

  // step 3: bills
  assert.equal(await title(page), "Your regular bills");
  await next(page);
  assert.match(await page.textContent(".su-body"), /Add your regular bills, or tick that you don’t have any/);
  await shot(page, "3-bills-empty");
  // a chip opens the amount editor; Cancel adds nothing
  await page.click('.su-chips [data-sa="chip"][data-id="rent"]'); await page.waitForSelector(".su-sheet");
  await page.fill('.su-sheet [data-sh="amount"]', "520");
  assert.match(await page.textContent(".su-sheet .su-conv"), /\$1,040 a fortnight/);
  await shot(page, "3-bill-sheet");
  await page.click('.su-sheet [data-sa="sheet-x"]');
  assert.equal(await page.locator(".su-list .su-row").count(), 0, "picked but not confirmed: not counted");
  await addBill(page, "rent", 520, "Week");
  await addBill(page, "groceries", 180, "Week");
  await addBill(page, "power", 160, "Month");
  await addBill(page, "internet", 75, "Month");
  await addBill(page, "mobile", 40, "Month");
  await addBill(page, "carins", 55, "Month");
  await addBill(page, "rego", 110, "Year");
  await addBill(page, "streaming", 25, "Month");
  assert.equal(await page.locator(".su-list .su-row").count(), 8);
  assert.match(await page.textContent(".su-total"), /\$1,568\.08\s*\/fn/);
  assert.match(await page.textContent('.su-row:has([data-id]) >> nth=6'), /Car rego.*\$110 a year.*\$4\.23/s);
  // the last bill is never hidden behind the footer once scrolled to the end
  await page.evaluate(() => document.querySelector(".su-host").scrollTo(0, 1e6));
  const lastBox = await page.locator(".su-list .su-row").last().boundingBox(), footBox = await page.locator(".su-foot").boundingBox();
  assert.ok(lastBox.y + lastBox.height <= footBox.y + 30, "the last bill sits above the Continue button");
  assert.equal((await page.textContent('.su-foot [data-sa="next"]')).trim(), "Continue with 8 bills");
  await page.evaluate(() => document.querySelector(".su-host").scrollTo(0, 0));
  await shot(page, "3-bills", true);
  await next(page);

  // step 4: accounts
  assert.equal(await title(page), "Your accounts");
  await next(page);
  assert.equal(await page.locator(".su-sec .su-err").count(), 3, "each section needs an answer");
  await addAccount(page, "bank", "Everyday", "Operating", 1240);
  await addAccount(page, "bank", "Online saver", "Savings");
  await addAccount(page, "invest", "Investment fund", "Investment", 2300);
  await addAccount(page, "debts", "Credit card", null, 640);
  assert.match(await page.textContent(".su-body"), /Online saver\s*Savings\s*Balance not added/, "an unknown balance isn't $0");
  await shot(page, "4-accounts", true);
  await next(page);

  // step 5: the plan, built around the bills
  assert.equal(await title(page), "Your payday plan");
  const hero = await page.textContent(".su-hero");
  assert.match(hero, /Every fortnight you get\s*\$2,400/);
  assert.match(hero, /Bills\s*\$1,568\.08/); assert.match(hero, /Planned\s*\$2,400/); assert.match(hero, /Left\s*\$0/);
  const plan = await page.$$eval('section[aria-labelledby="suPlanH"] .su-row', r => r.map(x => x.textContent.replace(/\s+/g, " ").trim()));
  assert.match(plan[0], /Bills & essentials 66%.*Covers your \$1,568\.08 of bills.*Goes to Everyday|Stays in Everyday/);
  assert.match(plan.join(" | "), /Emergency Fund 7%.*\$168/);
  // only real accounts were suggested; the one pay lands in shows as "Keep"
  const day = await page.textContent('section[aria-labelledby="suDayH"] .su-list');
  assert.match(day, /Your pay goes into\s*Everyday/);
  assert.match(day, /Keep in Everyday[\s\S]*\$1,824/);
  assert.match(day, /Transfer to Online saver[\s\S]*\$408/);
  assert.match(day, /Transfer to Investment fund[\s\S]*\$168/);
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), false);
  assert.equal(await writes(page), 0, "nothing is saved before Confirm");
  await shot(page, "5-plan", true);
  // double tap: one save
  await page.dblclick('.su-foot [data-sa="confirm"]');
  await page.waitForSelector(".su-done");
  assert.equal(await writes(page), 1, "saved once");
  assert.equal(await title(page), "You’re ready for payday");
  assert.match(await page.textContent(".su-body"), /Thursday, 10 December/);
  await shot(page, "6-done");
  const b = await budgetOf(page);
  assert.deepEqual(Object.values(b.spend).map(s => [s.name, s.amount, s.period]).sort(), [["Car insurance", 55, "Month"], ["Car rego", 110, "Year"], ["Electricity", 160, "Month"], ["Groceries", 180, "Week"], ["Internet", 75, "Month"], ["Mobile phone", 40, "Month"], ["Rent", 520, "Week"], ["Streaming", 25, "Month"]]);
  assert.deepEqual(b.setup, { completed: "2026-12-04", none: [] });
  assert.equal(Object.values(b.nw.accounts).find(a => a.name === "Online saver").balance, null);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mb-setup-")).length), 0, "the draft is cleared once saved");
  await page.click('.su-foot [data-sa="playbook"]');
  await page.waitForSelector("#sheet .pb-ready");
  assert.equal((await page.textContent("#sheet .pb-ready")).trim(), "Ready for payday");
  assert.match(await page.textContent("#sheet .pb"), /Transfer to\s*Online saver[\s\S]*?\$408\.00/);
  await shot(page, "7-playbook");
  await page.click('#sheet [data-sheet="close"]');
  assert.equal((await page.textContent(".ho-ready > span:not(.ho-ready-ic)")).trim(), "Ready for payday");
  assert.deepEqual(errors, []); await ctx.close();
});

/** The pages scroll inside setup; for a whole-page picture, let it flow (the footer then sits at the end). */
async function shotFull(page, name) {
  await page.addStyleTag({ content: "html,body{overflow:visible!important;height:auto!important} .su-host,#auth.im{position:static!important;overflow:visible!important;height:auto!important} .su-foot{position:static!important}", }).then(h => h.evaluate(n => n.id = "fullshot"));
  await page.screenshot({ path: join(SHOTS, `p13c1-${name}.png`), fullPage: true });
  await page.evaluate(() => document.getElementById("fullshot")?.remove());
}
async function soloTo(page, stage, { pay = 2400, freq = "fortnightly", payday = "2026-11-26" } = {}) {
  await stepOne(page);
  if (stage === 2) return;
  await page.fill('[data-su="pay.0"]', String(pay)); await page.check(`input[name="sufreq0"][value="${freq}"]`);
  await page.fill('[data-su="payday.0"]', payday); await next(page);
  await page.waitForSelector('.su[data-stage="3"]');
}

test("a couple with different paydays: shared bills only, whose accounts, each person's own payday steps", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await page.check('#fHousehold input[name="obmode"][value="with"]');
  await page.fill('#fHousehold [name="me"]', "Sam"); await page.fill('#fHousehold [name="them"]', "Alex");
  assert.equal(await page.inputValue('#fHousehold [name="name"]'), "Sam & Alex");
  await shot(page, "c1-budget");
  await page.click('#fHousehold button[type="submit"]'); await page.waitForSelector('.su[data-stage="2"]');
  assert.equal(await title(page), "Your pay");
  await page.fill('[data-su="pay.0"]', "2400"); await page.fill('[data-su="payday.0"]', "2026-11-26");
  await page.fill('[data-su="pay.1"]', "4100"); await page.check('input[name="sufreq1"][value="monthly"]');
  await next(page);
  assert.match(await page.textContent(".su-body"), /Add the date Alex was last paid/, "nobody's payday is made up");
  await shot(page, "c2-income-error");
  await page.fill('[data-su="payday.1"]', "2026-11-15"); await next(page);
  await page.waitForSelector('.su[data-stage="3"]');
  assert.equal(await title(page), "Your shared bills");
  assert.match(await page.textContent(".su .lead"), /Leave out personal bills/);
  await addBill(page, "rent", 700, "Week"); await addBill(page, "power", 220, "Month");
  await addBill(page, "mortgage", 0.01, "Fortnight", "Car loan"); // a typed-in name stays as typed
  await page.click('.su-list [data-sa="rmbill"] >> nth=2');
  assert.equal(await page.locator(".su-list .su-row").count(), 2, "quick remove");
  await next(page); await page.waitForSelector('.su[data-stage="4"]');
  await addAccount(page, "bank", "Joint everyday", "Operating", null, "");
  await addAccount(page, "bank", "Sam’s everyday", "Operating", 300, 0);
  await addAccount(page, "bank", "Alex’s everyday", "Operating", 500, 1);
  await addAccount(page, "bank", "Joint savings", "Savings", 8000, "");
  await page.check('input[data-su="none.invest"]'); await page.check('input[data-su="none.debts"]');
  assert.match(await page.textContent(".su-body"), /Sam’s everyday\s*Everyday · Sam/);
  assert.match(await page.textContent(".su-body"), /Joint everyday\s*Everyday · Shared/);
  await shotFull(page, "c4-accounts");
  await next(page); await page.waitForSelector('.su[data-stage="5"]');
  assert.match(await page.textContent(".su-hero"), /Together you get, a fortnight/);
  // each person's payday: their own pay account and transfers
  const sam = await page.textContent('section[aria-labelledby="suDayH"] .su-list');
  assert.match(sam, /Sam’s pay goes into\s*Sam’s everyday/);
  assert.match(sam, /Transfer to Joint everyday/);
  await page.check('input[name="supayer"] >> nth=1');
  const alex = await page.textContent('section[aria-labelledby="suDayH"] .su-list');
  assert.match(alex, /Alex’s pay goes into\s*Alex’s everyday/);
  // Alex's own monthly $4,100, in the same shares: $820 + $1,435 + $1,066 + $533 + $246
  const cents = [...alex.matchAll(/\$([\d,]+(?:\.\d\d)?)/g)].map(m => Math.round(Number(m[1].replace(/,/g, "")) * 100));
  assert.equal(cents.reduce((a, b) => a + b, 0), 410000, "Alex's steps add up to Alex's pay");
  assert.match(alex, /Transfer to Joint everyday\s*Bills & essentials\s*\$1,435/);
  await shotFull(page, "c5-plan");
  // personal goals have more than one savings place to choose from? Only one shared saver: chosen. Investing: no account
  const why = await page.textContent("#suWhy");
  if (!(await page.isDisabled('.su-foot [data-sa="confirm"]'))) assert.equal(why.trim(), "");
  else {
    // anything left to choose: name a place, then it's ready
    for (let i = 0; i < 8 && await page.isDisabled('.su-foot [data-sa="confirm"]'); i++) {
      const row = page.locator('section[aria-labelledby="suPlanH"] .su-row:has(.warn-t) [data-sa="alloc"]').first();
      if (!(await row.count())) break;
      await row.click(); await page.waitForSelector(".su-sheet");
      await page.selectOption('.su-sheet [data-sh="dest"]', "label");
      await page.fill('.su-sheet [data-sh="label"]', "Joint savings");
      await page.selectOption('.su-sheet [data-sh="dest"]', { label: "Joint savings (shared)" });
      await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
    }
  }
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), false, await page.textContent("#suWhy"));
  await page.click('.su-foot [data-sa="confirm"]'); await page.waitForSelector(".su-done");
  const b = await budgetOf(page);
  const people = Object.values(b.people);
  assert.deepEqual(people.map(p => [p.name, p.pay, p.freq, p.payday]).sort(), [["Alex", 4100, "monthly", "2026-11-15"], ["Sam", 2400, "fortnightly", "2026-11-26"]]);
  assert.equal(b.mode, "shared");
  const accs = Object.values(b.nw.accounts);
  assert.equal(accs.find(a => a.name === "Joint everyday").owner, null);
  assert.equal(accs.find(a => a.name === "Sam’s everyday").owner, people.find(p => p.name === "Sam").id);
  assert.deepEqual(b.setup.none.sort(), ["debts", "invest"]);
  assert.deepEqual(errors, []); await ctx.close();
});

test("a partner can add their pay later: nothing is invented, and the plan says it uses the pay entered so far", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await stepOne(page, { mode: "with" });
  await page.fill('[data-su="pay.0"]', "2400"); await page.fill('[data-su="payday.0"]', "2026-11-26");
  await page.check('[data-su="later.1"]');
  assert.equal(await page.locator('[data-su="pay.1"]').count(), 0);
  await shot(page, "c2-later");
  await next(page); await page.waitForSelector('.su[data-stage="3"]');
  await addBill(page, "rent", 500, "Week");
  await next(page);
  await addAccount(page, "bank", "Everyday", "Operating", 100, "");
  await page.check('input[data-su="none.invest"]'); await page.check('input[data-su="none.debts"]');
  await next(page); await page.waitForSelector('.su[data-stage="5"]');
  assert.match(await page.textContent(".su-body"), /Alex can add theirs after joining/);
  assert.match(await page.textContent(".su-hero"), /\$2,400/, "only Sam's pay");
  await shot(page, "c5-later");
  assert.deepEqual(errors, []); await ctx.close();
});

test("required answers: names before the household is made; each step says what's missing; Back keeps everything", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  assert.equal(await page.isDisabled('#fHousehold button[type="submit"]'), true, "no choice made for you");
  await page.check('#fHousehold input[name="obmode"][value="with"]');
  await page.fill('#fHousehold [name="me"]', "");
  await page.click('#fHousehold button[type="submit"]');
  assert.match(await page.textContent("#fHousehold"), /Add your first name/);
  assert.match(await page.textContent("#fHousehold"), /Add their first name/);
  assert.equal(await page.evaluate(() => document.activeElement.name), "me");
  assert.equal(await fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "create_household").length), 0, "nothing created");
  await shot(page, "1-errors");
  await page.check('#fHousehold input[name="obmode"][value="solo"]');
  await page.fill('#fHousehold [name="me"]', "Sam");
  await page.click('#fHousehold button[type="submit"]'); await page.waitForSelector('.su[data-stage="2"]');
  await page.fill('[data-su="pay.0"]', "2400"); await page.fill('[data-su="payday.0"]', "2026-12-20");
  await next(page);
  assert.match(await page.textContent(".su-body"), /Pick your last payday: today or earlier/);
  await page.fill('[data-su="payday.0"]', "2026-11-26"); await next(page);
  await page.waitForSelector('.su[data-stage="3"]');
  await addBill(page, "", 30, "Month", "Gym");
  await page.click(".su-back"); await page.waitForSelector('.su[data-stage="2"]');
  assert.equal(await page.inputValue('[data-su="pay.0"]'), "2,400");
  assert.equal(await page.inputValue('[data-su="payday.0"]'), "2026-11-26");
  await page.click(".su-back"); await page.waitForSelector('.su[data-stage="1"]');
  assert.equal(await page.inputValue('[data-su="name.0"]'), "Sam");
  assert.match(await page.textContent(".su-body"), /Household: Sam’s budget/);
  await next(page); await next(page);
  await page.waitForSelector('.su[data-stage="3"]');
  assert.match(await page.textContent(".su-list"), /Gym\s*\$30 a month/);
  // a bill without an amount can't be added
  await page.click('.su-chips [data-sa="chip"][data-id="water"]').catch(() => page.click('.su-chips [data-sa="chip"][data-id=""]'));
  await page.waitForSelector(".su-sheet"); await page.click('.su-sheet [data-sa="sheet-ok"]');
  assert.match(await page.textContent(".su-sheet"), /Enter an amount above \$0/);
  await page.keyboard.press("Escape"); await page.waitForSelector(".su-sheet", { state: "detached" });
  assert.equal(await page.locator(".su-list .su-row").count(), 1);
  assert.deepEqual(errors, []); await ctx.close();
});

test("refresh part-way: 'Welcome back', with everything kept on this device; Start again clears it", { skip }, async () => {
  // a household that exists with an empty budget (the fake server forgets new households on reload)
  const { page, errors, ctx } = await open(null, { ...phone(), hash: "", waitFor: ".su", init: { households: [{ id: "hh-1", name: "Sam’s budget", role: "owner", budget: {}, members: [{ user_id: "u-me", display_name: "Sam", role: "owner" }] }] } });
  assert.equal(await title(page), "Who is this budget for?", "no names kept from before: step 1 in the app");
  await page.check('input[name="sumode"][value="solo"]');
  assert.equal(await page.inputValue('[data-su="name.0"]'), "Sam");
  await next(page); await page.waitForSelector('.su[data-stage="2"]');
  await page.fill('[data-su="pay.0"]', "2400"); await page.fill('[data-su="payday.0"]', "2026-11-26"); await next(page);
  await page.waitForSelector('.su[data-stage="3"]');
  await addBill(page, "rent", 520, "Week");
  await page.reload(); await page.waitForSelector(".su");
  assert.equal(await title(page), "Welcome back, Sam");
  await shot(page, "r-resume");
  await page.click('.su-foot [data-sa="resume"]'); await page.waitForSelector('.su[data-stage="3"]');
  assert.match(await page.textContent(".su-list"), /Rent\s*\$520 a week/);
  assert.equal(await writes(page), 0, "still nothing saved to the budget");
  await page.reload(); await page.waitForSelector(".su");
  page.once("dialog", d => d.accept());
  await page.click('.su-foot [data-sa="restart"]'); await page.waitForSelector('.su[data-stage="1"]');
  await next(page); await page.waitForSelector('.su[data-stage="2"]');
  assert.equal(await page.inputValue('[data-su="pay.0"]'), "", "cleared");
  assert.deepEqual(errors, []); await ctx.close();
});

test("no bills and no accounts, truthfully: a plan with places named in words; the 'none' answers are remembered", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await soloTo(page, 3);
  await page.check('input[data-su="noBills"]');
  assert.equal((await page.textContent('.su-foot [data-sa="next"]')).trim(), "Continue with no bills");
  await shot(page, "3-no-bills");
  await next(page); await page.waitForSelector('.su[data-stage="4"]');
  for (const k of ["bank", "invest", "debts"]) await page.check(`input[data-su="none.${k}"]`);
  await shot(page, "4-none");
  await next(page); await page.waitForSelector('.su[data-stage="5"]');
  assert.match(await page.textContent("#suWhy"), /Choose where your pay goes in/);
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), true);
  await shot(page, "5-unresolved");
  await page.click('.su [data-sa="src"]'); await page.waitForSelector(".su-sheet");
  await page.selectOption('.su-sheet [data-sh="dest"]', "label"); await page.fill('.su-sheet [data-sh="label"]', "ANZ everyday");
  await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
  for (let i = 0; i < 6 && await page.isDisabled('.su-foot [data-sa="confirm"]'); i++) {
    await page.locator('section[aria-labelledby="suDayH"] [data-sa="alloc"]').first().click(); await page.waitForSelector(".su-sheet");
    await page.selectOption('.su-sheet [data-sh="dest"]', "label"); await page.fill('.su-sheet [data-sh="label"]', "ANZ savings");
    await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
  }
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), false);
  const plan = await page.textContent('section[aria-labelledby="suPlanH"]');
  assert.doesNotMatch(plan, /Bills & essentials/, "no bills: no bills part (0%)");
  await page.click('.su-foot [data-sa="confirm"]'); await page.waitForSelector(".su-done");
  const b = await budgetOf(page);
  assert.deepEqual(b.setup.none, ["bills", "bank", "invest", "debts"]);
  assert.equal(Object.keys(b.spend || {}).length, 0); assert.equal(Object.keys(b.nw.accounts || {}).length, 0);
  await page.click('.su-foot [data-sa="home"]');
  await page.waitForSelector("#app .home");
  assert.doesNotMatch(await page.textContent("#app"), /Add expenses to check/);
  // (Phase 14: Home shows only what needs attention, so "no bills" is not an alert there; the plan says it's ready)
  assert.match(await page.textContent("#app"), /Ready for payday/);
  assert.deepEqual(errors, []); await ctx.close();
});

test("bills more than pay: says so, can't be confirmed, and links back to fix it", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await soloTo(page, 3, { pay: 1500 });
  await addBill(page, "rent", 900, "Fortnight"); await addBill(page, "groceries", 400, "Fortnight"); await addBill(page, "rego", 6000, "Year");
  await next(page); await page.check('input[data-su="none.bank"]'); await page.check('input[data-su="none.invest"]'); await page.check('input[data-su="none.debts"]');
  await next(page); await page.waitForSelector('.su[data-stage="5"]');
  assert.match(await page.textContent(".su .lead"), /Your bills are more than your pay/);
  assert.match(await page.textContent(".su-hero"), /Over by\s*\$30\.77/);
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), true);
  assert.match(await page.textContent("#suWhy"), /Over-planned by \$30\.77 a fortnight/);
  await shot(page, "5-over");
  await page.click('.su [data-sa="goto"][data-id="3"]'); await page.waitForSelector('.su[data-stage="3"]');
  assert.deepEqual(errors, []); await ctx.close();
});

test("changing the plan: below the bills, or not adding up, is never 'ready'", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await soloTo(page, 3);
  await addBill(page, "rent", 520, "Week");
  await next(page); await addAccount(page, "bank", "Everyday", "Operating", 0);
  await addAccount(page, "bank", "Saver", "Savings"); await addAccount(page, "invest", "Fund", "Investment");
  await page.check('input[data-su="none.debts"]'); await next(page);
  await page.waitForSelector('.su[data-stage="5"]');
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), false);
  await page.click('.su [data-sa="alloc"][data-id="js"]'); await page.waitForSelector(".su-sheet");
  for (let i = 0; i < 3; i++) await page.click('.su-sheet [data-sa="pct-"]');
  await shot(page, "5-adjust");
  await page.click('.su-sheet [data-sa="sheet-ok"]');
  assert.match(await page.textContent("#suWhy"), /doesn’t have a plan yet|doesn’t cover your bills/);
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), true);
  await page.click('.su [data-sa="alloc"][data-id^="fun-"]'); await page.waitForSelector(".su-sheet");
  for (let i = 0; i < 3; i++) await page.click('.su-sheet [data-sa="pct+"]');
  await page.click('.su-sheet [data-sa="sheet-ok"]');
  assert.match(await page.textContent("#suWhy"), /Your bills part doesn’t cover your bills/);
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), true);
  await page.click('.su [data-sa="alloc"][data-id^="fun-"]'); await page.waitForSelector(".su-sheet");
  for (let i = 0; i < 6; i++) await page.click('.su-sheet [data-sa="pct+"]');
  await page.click('.su-sheet [data-sa="sheet-ok"]');
  assert.match(await page.textContent("#suWhy"), /adds up to more than your pay|doesn’t cover/);
  assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), true);
  assert.deepEqual(errors, []); await ctx.close();
});

test("someone whose budget already exists never sees setup; a viewer of an empty household just waits", { skip }, async () => {
  const S = blankBudget({ name: "Sam", mode: "solo" }); S.people[0].pay = 2000; S.people[0].payday = "2026-11-26";
  let o = await open(null, { ...phone(), hash: "home", waitFor: "#app .home", init: { households: [{ id: "hh-1", name: "Ours", role: "owner", budget: toStored(S), members: [{ user_id: "u-me", display_name: "Sam", role: "owner" }] }] } });
  assert.equal(await o.page.locator(".su").count(), 0);
  assert.deepEqual(o.errors, []); await o.ctx.close();
  // an empty-looking budget that was saved before (e.g. "Set up later" in an older version) is never replaced either
  const E = blankBudget({ name: "", mode: "solo" });
  o = await open(null, { ...phone(), hash: "home", waitFor: "#app .home, .su", init: { households: [{ id: "hh-1", name: "Ours", role: "owner", budget: toStored(E), members: [{ user_id: "u-me", display_name: "Sam", role: "owner" }] }] } });
  assert.equal(await o.page.locator(".su").count(), 0, "an existing budget is never sent through setup");
  await o.ctx.close();
  o = await open(null, { ...phone(), hash: "", waitFor: ".su", init: { households: [{ id: "hh-1", name: "Ours", role: "viewer", budget: {}, members: [{ user_id: "u-o", display_name: "Ana", role: "owner" }, { user_id: "u-me", display_name: "Sam", role: "viewer" }] }] } });
  assert.equal(await title(o.page), "Ana is still setting up this budget");
  assert.equal(await o.page.locator(".su [data-sa='next'], .su input").count(), 0, "nothing to change");
  await shot(o.page, "viewer-wait");
  assert.deepEqual(o.errors, []); await o.ctx.close();
});

test("offline at the end: saved on this phone, then synced; a failed save can be retried without adding anything twice", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await soloTo(page, 3);
  await addBill(page, "rent", 520, "Week"); await next(page);
  await addAccount(page, "bank", "Everyday", "Operating", 10); await addAccount(page, "bank", "Saver", "Savings"); await addAccount(page, "invest", "Fund", "Investment");
  await page.check('input[data-su="none.debts"]'); await next(page); await page.waitForSelector('.su[data-stage="5"]');
  // a save that fails: the plan stays, Try again
  await fake(page, () => { window.__fake.failNext = 2; }); // (the store tries twice)
  await page.click('.su-foot [data-sa="confirm"]');
  await page.waitForSelector(".su-warn[role=alert]");
  assert.match(await page.textContent(".su-body"), /couldn’t save your plan yet/);
  assert.equal((await page.textContent('.su-foot [data-sa="confirm"]')).trim(), "Try again");
  await page.click('.su-foot [data-sa="confirm"]'); await page.waitForSelector(".su-done");
  const b = await budgetOf(page);
  assert.equal(Object.keys(b.spend).length, 1, "one rent, not two"); assert.equal(Object.keys(b.nw.accounts).length, 3);
  assert.deepEqual(errors.filter(e => !/Failed to fetch/.test(e)), []); await ctx.close();
  // offline
  const o = await newUser();
  await soloTo(o.page, 3);
  await o.page.check('input[data-su="noBills"]'); await next(o.page);
  await addAccount(o.page, "bank", "Everyday", "Operating", 10); await o.page.check('input[data-su="none.invest"]'); await o.page.check('input[data-su="none.debts"]');
  await next(o.page); await o.page.waitForSelector('.su[data-stage="5"]');
  for (let i = 0; i < 6 && await o.page.isDisabled('.su-foot [data-sa="confirm"]'); i++) {
    await o.page.locator('section[aria-labelledby="suDayH"] [data-sa="alloc"]').first().click(); await o.page.waitForSelector(".su-sheet");
    await o.page.selectOption('.su-sheet [data-sh="dest"]', "label"); await o.page.fill('.su-sheet [data-sh="label"]', "Kiwibank savings");
    await o.page.click('.su-sheet [data-sa="sheet-ok"]'); await o.page.waitForSelector(".su-sheet", { state: "detached" });
  }
  await o.ctx.setOffline(true);
  await o.page.click('.su-foot [data-sa="confirm"]'); await o.page.waitForSelector(".su-done");
  assert.match(await o.page.textContent(".su-body"), /Your plan is on this phone[\s\S]*hasn’t reached your household yet/); // (13C.1.1) not "saved" until the server has it
  await shot(o.page, "6-done-offline");
  await o.ctx.setOffline(false);
  await o.page.waitForFunction(() => window.__fake.budget && window.__fake.budget.setup, null, { timeout: 15000 });
  assert.equal(Object.keys((await budgetOf(o.page)).people).length, 1);
  await o.ctx.close();
});

test("drafts are this person's only: another person's is never shown, and signing out clears it", { skip }, async () => {
  const other = JSON.stringify({ user: "u-other", hh: "hh-9", saved: Date.now(), draft: { v: 1, stage: 3, done: 2, mode: "solo", people: [{ id: "p1", name: "Ana", pay: 9999 }], bills: [], accounts: [], none: {}, dest: {} } });
  const { page, errors, ctx } = await newUser({ storage: { "mb-setup-v1-u-other:hh-9": other } });
  await stepOne(page);
  assert.equal(await page.evaluate(() => localStorage.getItem("mb-setup-v1-u-other:hh-9")), null, "someone else's draft is removed");
  assert.equal(await page.inputValue('[data-su="pay.0"]'), "");
  await page.fill('[data-su="pay.0"]', "2400"); await page.fill('[data-su="payday.0"]', "2026-11-26"); await next(page);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mb-setup-v1-u-me:")).length), 1);
  const raw = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith("mb-setup-v1-u-me:"))));
  assert.doesNotMatch(raw, /password|token|email|@/i, "only setup's answers");
  // signing out (offered on step 1)
  await page.click(".su-back"); await page.click(".su-back"); await page.waitForSelector('.su[data-stage="1"]');
  await page.click('[data-auth="signout"]');
  await page.waitForFunction(() => !Object.keys(localStorage).some(k => k.startsWith("mb-setup-")), null, { timeout: 2000 }); // gone as soon as you sign out
  await page.waitForSelector("#fSignin, .wl-track");
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mb-setup-")).length), 0, "gone after sign-out");
  assert.deepEqual(errors, []); await ctx.close();
});

test("keyboard: Enter moves on, a sheet keeps focus inside and Escape closes it, back to where you were", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await soloTo(page, 3);
  await page.focus('.su-chips [data-sa="chip"][data-id="rent"]'); await page.keyboard.press("Enter");
  await page.waitForSelector(".su-sheet");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.sh), "amount", "the amount, ready to type");
  await page.keyboard.type("520");
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); assert.ok(await page.evaluate(() => !!document.activeElement.closest(".su-sheet")), "focus stays in the sheet"); }
  await page.keyboard.press("Escape"); await page.waitForSelector(".su-sheet", { state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "rent", "back on the chip");
  await page.keyboard.press("Enter"); await page.waitForSelector(".su-sheet");
  await page.keyboard.type("520"); await page.keyboard.press("Enter");
  await page.waitForSelector(".su-sheet", { state: "detached" });
  assert.equal(await page.locator(".su-list .su-row").count(), 1);
  const small = await page.$$eval(".su button, .su label.su-opt, .su label.su-check", els => els.filter(e => e.offsetParent && e.getBoundingClientRect().height < 40 && !e.classList.contains("su-tag")).map(e => e.className + ":" + e.textContent.trim().slice(0, 20)));
  assert.deepEqual(small, [], "tap targets are big enough");
  assert.deepEqual(errors, []); await ctx.close();
});

test("screens at 320, 390, 768 and 1440, light and dark: nothing spills sideways", { skip }, async () => {
  for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1440, 900]]) {
    for (const scheme of ["light", "dark"]) {
      const o = await open(null, { device: { viewport: { width: w, height: h }, colorScheme: scheme, ...(w < 700 ? { hasTouch: true, isMobile: true } : {}) }, clock: CLOCK, init: { households: [] }, waitFor: "#fHousehold", hash: "" });
      const p = o.page, tag = `${w}-${scheme}`;
      await stepOne(p, { mode: "with" });
      await p.fill('[data-su="pay.0"]', "2400"); await p.fill('[data-su="payday.0"]', "2026-11-26");
      await p.fill('[data-su="pay.1"]', "4100"); await p.check('input[name="sufreq1"][value="monthly"]'); await p.fill('[data-su="payday.1"]', "2026-11-15");
      if (w === 390 || w === 1440) await shot(p, `v-${tag}-2`);
      await next(p); await p.waitForSelector('.su[data-stage="3"]');
      for (const [k, a, per] of [["rent", 700, "Week"], ["groceries", 260, "Week"], ["power", 220, "Month"], ["internet", 80, "Month"], ["rego", 120, "Year"]]) await addBill(p, k, a, per);
      await shot(p, `v-${tag}-3`);
      await next(p);
      await addAccount(p, "bank", "Joint everyday", "Operating", 1500, ""); await addAccount(p, "bank", "Joint savings", "Savings", null, "");
      await addAccount(p, "invest", "KiwiSaver", "Super", 14850, 0); await addAccount(p, "debts", "Credit card", null, 640, "");
      await shot(p, `v-${tag}-4`);
      await next(p); await p.waitForSelector('.su[data-stage="5"]');
      await shot(p, `v-${tag}-5`);
      const over = await p.evaluate(() => [...document.querySelectorAll(".su *")].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className).slice(0, 5));
      assert.deepEqual(over, [], `${tag}: nothing wider than the screen`);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (w >= 900) assert.equal(await p.isVisible(".su-rail"), true, "desktop: the steps on the left");
      assert.deepEqual(o.errors, []); await o.ctx.close();
    }
  }
});

test("a household that exists but has no budget yet: step 1 in the app; type a name, tap Continue once, and it moves on", { skip }, async () => {
  // (found while reworking the older tests: leaving the name box redrew the page under the tap, so the first tap was lost)
  const { page, errors, ctx } = await open({}, { ...phone(), waitFor: ".su", hash: "" });
  assert.equal(await page.getAttribute(".su", "data-stage"), "1");
  assert.equal(await page.locator("#fHousehold").count(), 0, "the household is already made");
  await page.check('input[name="sumode"][value="with"]');
  await page.fill('[data-su="name.0"]', "Sam"); await page.fill('[data-su="name.1"]', "Alex");
  await page.click('.su-foot [data-sa="next"]'); // one real tap, straight from the name box
  await page.waitForSelector('.su[data-stage="2"]', { timeout: 3000 });
  assert.match(await page.textContent(".su-body"), /Alex/);
  assert.deepEqual(errors, []); await ctx.close();
});
