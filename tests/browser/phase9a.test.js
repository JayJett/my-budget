/* Phase 9A: five-tab navigation with Wealth, the Home dashboard, the household menu, the profile ✕,
   and optional setup step 4 (your accounts). Uses the fake Supabase (no real accounts or data). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored, blankBudget } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, fake, goTab, settle, completeSetup } from "./helpers.js";

setup();
const RICH = toStored(migrate(RICH_V3));
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const phone = (w = 390, h = 844) => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } });
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p9a-${name}.png`) });
const hash = page => page.evaluate(() => location.hash);
const budgetOf = page => fake(page, () => window.__fake.budget);
const vals = o => Object.values(o || {});
const sideways = page => page.evaluate(() => document.scrollingElement.scrollWidth > innerWidth + 1);
const TWO = (extra = {}) => ({ households: [
  { id: "hh-1", name: "Ana & Ben", role: "owner", budget: RICH, ...extra },
  { id: "hh-2", name: "Mum’s budget", role: "editor", budget: toStored({ ...blankBudget({ name: "Mum" }), note: "Mum’s numbers" }) },
] });

/* ---------------- navigation ---------------- */
test("lands on Home; five tabs; Wealth has Accounts | Investments | History; Back and Forward follow", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), storage: ALL_DONE, hash: "", waitFor: "#app .home" });
  assert.deepEqual(await page.$$eval("#tabs .tab .tl", e => e.map(x => x.textContent)), ["Home", "Budget", "Expenses", "Goals", "Wealth"]);
  assert.equal(await page.getAttribute('#tabs [data-tab="home"]', "aria-selected"), "true");
  await page.click('#tabs [data-tab="wealth"]'); await page.waitForSelector(".wl-nav");
  assert.equal(await hash(page), "#wealth/accounts");
  assert.deepEqual(await page.$$eval(".wl-nav .wl-t > span:first-child", e => e.map(x => x.textContent)), ["Accounts", "Investments", "History"]);
  assert.ok(await page.isVisible("#app .nw-hero"), "Accounts is the old Net worth");
  await page.click('.wl-nav [data-tab="invest"]'); await page.waitForSelector("#app .iv-hero");
  assert.equal(await hash(page), "#wealth/investments");
  assert.equal(await page.getAttribute('#tabs [data-tab="wealth"]', "aria-selected"), "true", "Wealth stays lit");
  await page.click('.wl-nav [data-tab="progress"]'); await page.waitForSelector("#app .pg-page, #app .pg-start, #app .pg-hero");
  assert.equal(await hash(page), "#wealth/history");
  await shot(page, "wealth-history");
  await page.click('#tabs [data-tab="goals"]'); await page.waitForSelector("#app .gl-page");
  await page.click('#tabs [data-tab="wealth"]'); await page.waitForSelector(".wl-nav");
  assert.equal(await hash(page), "#wealth/history", "Wealth reopens where you were");
  await page.goBack(); await page.waitForSelector("#app .gl-page");
  await page.goBack(); await page.waitForSelector("#app .pg-page, #app .pg-start, #app .pg-hero");
  await page.goForward(); await page.waitForSelector("#app .gl-page");
  assert.equal(await sideways(page), false);
  assert.deepEqual(errors, []); await ctx.close();
});

test("old links open the right place, and the address is tidied", { skip }, async () => {
  for (const [old, want, sel] of [["net-worth", "#wealth/accounts", "#app .nw-hero"], ["investments", "#wealth/investments", "#app .iv-hero"], ["progress", "#wealth/history", ".wl-nav"], ["joint-spending", "#expenses", "#app .sp-page"], ["goals", "#goals", "#app .gl-page"], ["budget", "#budget", "#app .b-income"]]) {
    const { page, errors, ctx } = await open(RICH, { ...phone(), storage: ALL_DONE, hash: old, waitFor: sel });
    await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange")));
    await page.waitForFunction(w => location.hash === w, want);
    assert.deepEqual(errors, [], old); await ctx.close();
  }
});

test("the bottom bar fits 320–430px with no sideways scroll; every screen draws", { skip }, async () => {
  for (const w of [320, 375, 390, 430]) {
    const { page, errors, ctx } = await open(RICH, { ...phone(w, 700), storage: ALL_DONE, hash: "", waitFor: "#app .home" });
    const tabs = await page.$$eval("#tabs .tab", e => e.map(x => { const r = x.getBoundingClientRect(); return [r.left, r.right, r.width]; }));
    assert.equal(tabs.length, 5);
    tabs.forEach(([l, r, wd]) => { assert.ok(l >= -0.5 && r <= w + 0.5, `w=${w} tab inside`); assert.ok(wd >= 44, `w=${w} tab ${wd}px wide`); });
    for (const t of ["home", "budget", "spending", "goals", "networth", "invest", "progress"]) {
      await goTab(page, t);
      assert.equal(await sideways(page), false, `${w}px ${t}`);
    }
    if (w === 320) await shot(page, "tabs-320");
    assert.deepEqual(errors, [], `${w}`); await ctx.close();
  }
});

/* ---------------- Home ---------------- */
test("Home (shared): each person's own payday and pay, never added together; figures match the other screens", { skip }, async () => {
  const b = JSON.parse(JSON.stringify(RICH));
  const ids = Object.keys(b.people); b.people[ids[0]].payday = "2026-11-06"; b.people[ids[1]].payday = "";
  const { page, errors, ctx } = await open(b, { ...phone(), storage: ALL_DONE, hash: "", waitFor: "#app .home" });
  assert.equal(await page.textContent("#homeRoot h1.sr-only"), "Home"); // (Phase 14: opens on the payday ring; the heading is for screen readers)
  const pay = await page.textContent(".ho-pay");
  assert.match(pay, /Next payday/); assert.match(pay, /In \d+ days|Today|Tomorrow/);
  assert.match(await page.textContent("#homeRoot"), /No payday yet/, "the other person has no date, and none is made up");
  assert.doesNotMatch(pay, /\$4,300/, "two people's pay isn't added up as one payday");
  assert.equal(await page.locator(".ho-fig").count(), 0, "financial tiles were removed");
  assert.match(await page.locator(".ho-pay .ho-big").innerText(), /\$2,400(?!\.)/);
  await shot(page, "home-shared");
  await goTab(page, "networth"); await page.waitForSelector("#app .nw-hero");
  assert.equal(await hash(page), "#wealth/accounts");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Home for a brand-new solo budget: no made-up balances or dates; next steps open the right place", { skip }, async () => {
  const { page, errors, ctx } = await open({}, { ...phone(), storage: ALL_DONE, hash: "", waitFor: ".su" });
  await completeSetup(page, { mode: "solo", to: "done" });
  assert.match(await page.textContent(".su-done .lead"), /Your plan is saved/);
  assert.equal((await page.textContent('.su-foot [data-sa="playbook"]')).trim(), "Open my Payday Playbook");
  await page.click('.su-foot [data-sa="home"]'); await page.waitForSelector("#app .home");
  assert.equal(await hash(page), "#home");
  // Phase 9C.2: setup asks for the last payday, so the payday card counts down from the start
  assert.match(await page.textContent(".ho-pay"), /\$2,000/); assert.match(await page.textContent(".ho-pay"), /Next payday/);
  assert.doesNotMatch(await page.textContent(".ho-pay"), /Set a payday/);
  assert.match(await page.textContent("#homeRoot"), /Every dollar planned/); // (Phase 14 wording)
  assert.equal(await page.locator(".ho-fig").count(), 0, "no placeholder net worth");
  await shot(page, "home-new-solo");
  assert.doesNotMatch(await page.textContent("#homeRoot"), /Add expenses/, "said no bills in setup: no nag"); // (Phase 14: Home shows only what needs attention)
  assert.deepEqual(errors, []); await ctx.close();
});

test("Home with huge numbers at 320px: nothing overflows", { skip }, async () => {
  const b = JSON.parse(JSON.stringify(RICH));
  Object.values(b.people).forEach(p => { p.pay = 987654; });
  Object.values(b.nw.accounts).forEach(a => { a.balance = (a.balance || 0) * 1000; });
  const { page, errors, ctx } = await open(b, { ...phone(320, 640), storage: ALL_DONE, hash: "", waitFor: "#app .home" });
  assert.equal(await sideways(page), false);
  const over = await page.$$eval(".ho-fig b, .ho-big", e => e.filter(x => x.scrollWidth > x.clientWidth + 1).length);
  assert.equal(over, 0);
  assert.deepEqual(errors, []); await ctx.close();
});

/* ---------------- the household menu ---------------- */
test("household menu: your avatar still opens your menu; the household opens a small anchored dropdown", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(320, 640), storage: ALL_DONE, init: TWO() });
  await page.click("#menuBtn"); await page.waitForSelector("#drawer:not([hidden])");
  assert.equal(await page.locator('#drawer [data-switch]').count(), 0, "switching uses the header menu");
  await page.click('#drawer [data-act="household"]');
  await page.waitForSelector("#sheet #hhLookSec");
  await page.click('#sheet [data-sheet="close"]');
  await page.waitForSelector("#sheet", { state: "hidden" });
  await page.click("#menuBtn"); await page.waitForSelector("#drawer:not([hidden])");
  for (const a of ["profile", "history", "appearance", "tours", "data", "signout"]) assert.equal(await page.locator(`#drawer [data-act="${a}"]`).count(), 1, a);
  await page.keyboard.press("Escape"); await page.waitForSelector("#drawer", { state: "hidden" });
  await page.click("#hhBtn"); await page.waitForSelector("#hhPop");
  assert.equal(await page.getAttribute("#hhBtn", "aria-expanded"), "true");
  const pop = await page.locator("#hhPop").boundingBox(), btn = await page.locator("#hhBtn").boundingBox(), vp = page.viewportSize();
  assert.ok(pop.y >= btn.y + btn.height && pop.y - (btn.y + btn.height) < 16, "right under the household name");
  assert.ok(pop.x >= 0 && pop.x + pop.width <= vp.width, "inside the screen");
  assert.ok(pop.height < vp.height * 0.7, "a small dropdown, not a full-screen sheet");
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("scroll-locked")), false, "the page isn't locked");
  assert.equal(await page.getAttribute('#hhPop [data-switch="hh-1"]', "aria-checked"), "true", "the open household is marked");
  assert.equal(await page.locator('#hhPop [data-switch="hh-2"]').count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.switch), "hh-1", "focus in the menu");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.switch), "hh-2");
  await shot(page, "household-menu");
  await page.keyboard.press("Escape"); await page.waitForSelector("#hhPop", { state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement.id), "hhBtn", "focus back on the household name");
  await page.click("#hhBtn"); await page.waitForSelector("#hhPop");
  await page.mouse.click(160, 500); await page.waitForSelector("#hhPop", { state: "detached" });
  assert.deepEqual(errors, []); await ctx.close();
});

test("household menu: switch (no mix-up of data), settings, and create a household (the existing flow)", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(), storage: ALL_DONE, init: TWO(), hash: "", waitFor: "#app .home" });
  const before = await page.textContent(".ho-pay");
  await page.click("#hhBtn"); await page.click('#hhPop [data-switch="hh-2"]');
  await page.waitForFunction(() => /Mum/.test(document.querySelector("#brandNames").textContent) && document.querySelector("#app .home"));
  assert.notEqual(await page.textContent("#app .home"), null);
  assert.doesNotMatch(await page.textContent("#app"), /Jarden and Madi|Madi/, "nothing from the other household");
  assert.notEqual(await page.textContent(".ho-pay"), before);
  await page.click("#hhBtn"); await page.click('#hhPop [data-hp="settings"]'); await page.waitForSelector("#sheet #hhLookSec");
  await page.click('#sheet [data-sheet="close"]');
  await page.click("#hhBtn"); await page.click('#hhPop [data-hp="create"]'); await page.waitForSelector("#sheet #setNewHH");
  await page.fill("#setNewHH input", "Holiday house"); await page.click("#setNewHH button[type=submit]");
  await page.waitForSelector(".su", { timeout: 10000 }); // a new household is empty: setup opens, as always
  assert.equal(await fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "create_household").length), 1, "made once, the usual way");
  await completeSetup(page, { mode: "solo" }); await page.waitForSelector("#hhBtn");
  assert.match(await page.textContent("#brandNames"), /Holiday house/);
  await page.click("#hhBtn");
  assert.equal(await page.locator("#hhPop [data-switch]").count(), 3, "all three households listed");
  assert.deepEqual(errors, []); await ctx.close();
});

/* ---------------- the profile ✕ ---------------- */
test("My profile: no ring round the ✕ when it opens; it still closes, and still shows focus for keyboards", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), storage: ALL_DONE });
  await page.click("#menuBtn"); await page.click('#drawer [data-act="profile"]'); await page.waitForSelector("#sheet .prof");
  assert.equal(await page.evaluate(() => document.activeElement.tagName), "H3", "focus on the title, not the ✕");
  const x = '#sheet .sheet-head [data-sheet="close"]';
  const look = () => page.$eval(x, e => { const c = getComputedStyle(e); return [c.outlineStyle, c.borderTopWidth, c.backgroundColor, c.boxShadow].join("|"); });
  assert.equal(await look(), "none|0px|rgba(0, 0, 0, 0)|none", "a plain ✕");
  const box = await page.locator(x).boundingBox(); assert.ok(box.width >= 44 && box.height >= 44, "still easy to tap");
  await shot(page, "profile-x");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.sheet), "close");
  assert.notEqual(await page.$eval(x, e => getComputedStyle(e).outlineStyle), "none", "keyboard focus still shows");
  await page.keyboard.press("Enter"); await page.waitForSelector("#sheet", { state: "hidden" });
  assert.deepEqual(errors, []); await ctx.close();
});

/* ---------------- setup step 4: your accounts ----------------
   Phase 13C.1: the new step 4 (bank, KiwiSaver and investments, debts; each can be "none") is covered by
   phase13c1.test.js: refresh and resume (test 5), a failed save and Try again (10), whose account in a
   shared household (2). What's kept here: every kind is saved once, as typed, and nothing is invented. */
test("step 4: everyday, savings, KiwiSaver and debts saved once, as typed; a taken name is caught; nothing invented; no Undo", { skip }, async () => {
  const { page, errors, ctx } = await open({}, { ...phone(375, 667), storage: ALL_DONE, hash: "", waitFor: ".su" });
  await completeSetup(page, { mode: "solo", to: "home", accounts: [
    ["bank", "Everyday", "Operating", 1250], ["bank", "Main Savings", "Savings", 10000],
    ["invest", "KiwiSaver", "Super", 12000], ["debts", "Credit card", "Debt", 600]] });
  const b = await budgetOf(page), nw = vals(b.nw.accounts);
  assert.deepEqual(nw.map(a => [a.name, a.type, a.balance]).sort(), [["Credit card", "Debt", 600], ["Everyday", "Operating", 1250], ["KiwiSaver", "Super", 12000], ["Main Savings", "Savings", 10000]], "each saved once, as typed");
  assert.equal(b.goals.ef.saved, null, "no separate emergency-fund balance invented");
  assert.equal(nw.some(a => /emergency/i.test(a.name)), false);
  await goTab(page, "networth");
  assert.match(await page.textContent("#app .nw-hero"), /\$22,650/, "net worth: 1,250 + 10,000 + 12,000 − 600");
  assert.equal(await page.isVisible("#undoBtn"), false, "setup isn't something to undo");
  assert.deepEqual(errors, []); await ctx.close();
  // a name that's already used is caught (goals find accounts by name)
  const o = await open({}, { ...phone(375, 667), storage: ALL_DONE, hash: "", waitFor: ".su" });
  await o.page.check('input[name="sumode"][value="solo"]'); await o.page.fill('[data-su="name.0"]', "Sam"); await o.page.click('.su-foot [data-sa="next"]');
  await o.page.fill('[data-su="pay.0"]', "2000"); await o.page.check('input[name="sufreq0"][value="fortnightly"]'); await o.page.fill('[data-su="payday.0"]', "2026-11-05");
  await o.page.click('.su-foot [data-sa="next"]'); await o.page.check('input[data-su="noBills"]'); await o.page.click('.su-foot [data-sa="next"]');
  await o.page.waitForSelector('.su[data-stage="4"]');
  for (const n of ["Main Savings", "main savings"]) {
    await o.page.click('.su [data-sa="acc-add"][data-id="bank"]'); await o.page.waitForSelector(".su-sheet");
    await o.page.check('.su-sheet input[name="shtype"][value="Savings"]'); await o.page.fill('.su-sheet [data-sh="name"]', n);
    await o.page.click('.su-sheet [data-sa="sheet-ok"]');
  }
  assert.match(await o.page.textContent(".su-sheet"), /already have an account with that name/);
  assert.deepEqual(o.errors, []); await o.ctx.close();
});
