/* Phase 9A.1: a calmer payday card, no Reminders in your menu (the bell has them), no pill behind the
   chosen tab, step 4's buttons the right way round, and date boxes that fit on small phones. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored, blankBudget } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, fake, goTab, settle } from "./helpers.js";

setup();
const RICH = toStored(migrate(RICH_V3));
const PAYDAY_CLOCK = new Date("2026-11-04T00:00:00Z");
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const phone = (w = 390, h = 844, dark = false) => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, ...(dark ? { colorScheme: "dark" } : {}) } });
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p9a1-${name}.png`) });
const withPaydays = (a, b) => { const x = JSON.parse(JSON.stringify(RICH)), ids = Object.keys(x.people); x.people[ids[0]].payday = a; x.people[ids[1]].payday = b; return x; };

test("payday card: one date and countdown, then each person and their pay; no 'Planned, not yet…' line; nothing added up", { skip }, async () => {
  const { page, errors, ctx } = await open(withPaydays("2026-11-04", "2026-11-04"), { ...phone(390, 844, true), storage: ALL_DONE, hash: "", waitFor: "#app .home", clock: PAYDAY_CLOCK });
  const card = await page.textContent(".ho-pay");
  assert.doesNotMatch(card, /Planned, not yet in your account/);
  assert.equal((card.match(/Nov/g) || []).length, 1, "the date appears once");
  assert.match(card, /Jarden · Wed 4 Nov/); // (Phase 14: whose payday sits with its date, under the amount)
  assert.match(card, /Madi[\s\S]*\$1,900(?!\.)/);
  assert.match(card, /\$2,400(?!\.)/);
  assert.doesNotMatch(card, /\$4,300/, "no total of two people's pay");
  await shot(page, "pay-same-day");
  await ctx.close(); assert.deepEqual(errors, []);
});

test("payday card: different days stay apart, each with its own date; no payday yet says so", { skip }, async () => {
  let { page, errors, ctx } = await open(withPaydays("2026-11-04", "2026-11-06"), { ...phone(), storage: ALL_DONE, hash: "", waitFor: "#app .home", clock: PAYDAY_CLOCK });
  const later = page.locator(".ho-group button[data-pb-open]");
  assert.equal(await later.count(), 1);
  assert.match(await later.innerText(), /Madi[\s\S]*Fri,? 6 Nov/, "the second person’s own date");
  assert.match(await later.innerText(), /\$1,900(?!\.)/); // (Phase 14, 14A.1: each later payday shows its amount)
  await later.click();
  assert.match(await page.locator(".pb .pb-pay").innerText(), /\$1,900\.00/);
  assert.deepEqual(errors, []); await ctx.close();
  ({ page, errors, ctx } = await open(withPaydays("", ""), { ...phone(320, 640), storage: ALL_DONE, hash: "", waitFor: "#app .home" }));
  assert.match(await page.textContent(".ho-pay"), /Your pay/);
  assert.doesNotMatch(await page.textContent(".ho-pay"), /In \d+ days|Today|Tomorrow|Next payday/, "no countdown without a payday");
  assert.equal(await page.evaluate(() => document.scrollingElement.scrollWidth > innerWidth), false);
  assert.deepEqual(errors, []); await ctx.close();
});

test("Settings and the bell both lead to notification preferences", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), storage: ALL_DONE });
  await page.click("#menuBtn"); await page.waitForSelector("#drawer:not([hidden])");
  await page.click('#drawer [data-act="reminders"]');
  await page.waitForSelector("#sheet .rem-switches");
  await page.click('#sheet [data-sheet="close"]');
  await page.click("#menuBtn");
  for (const a of ["profile", "history", "appearance", "tours", "data", "signout"]) assert.equal(await page.locator(`#drawer [data-act="${a}"]`).count(), 1, a);
  await page.keyboard.press("Escape"); await page.waitForSelector("#drawer", { state: "hidden" });
  await page.click("#bellBtn"); await page.waitForSelector('#drawer [data-rem="settings"]');
  await page.click('#drawer [data-rem="settings"]'); await page.waitForSelector("#sheet .rem-switches");
  assert.deepEqual(errors, []); await ctx.close();
});

test("bottom bar: the chosen tab is its colour and a bolder label, with nothing behind it (Phase 13A; light and dark)", { skip }, async () => {
  for (const dark of [false, true]) {
    const { page, errors, ctx } = await open(RICH, { ...phone(390, 844, dark), storage: ALL_DONE, hash: "", waitFor: "#app .home" });
    for (const t of ["home", "budget", "spending", "goals", "wealth"]) {
      await page.click(`#tabs [data-tab="${t}"]`); await page.waitForSelector(`#tabs [data-tab="${t}"][aria-selected="true"]`);
      const s = await page.$eval(`#tabs [data-tab="${t}"]`, e => { const ti = getComputedStyle(e.querySelector(".ti")), tb = getComputedStyle(e); return [ti.backgroundColor, tb.backgroundColor, tb.color, getComputedStyle(e.querySelector(".tl")).fontWeight]; });
      assert.equal(s[0], "rgba(0, 0, 0, 0)", `${t}: no tint behind the icon`); assert.equal(s[1], "rgba(0, 0, 0, 0)");
      const off = await page.$eval(`#tabs .tab:not([aria-selected="true"])`, e => getComputedStyle(e).color);
      assert.notEqual(s[2], off, `${t}: coloured`); assert.ok(Number(s[3]) >= 700, `${t}: bolder label`);
    }
    if (dark) await shot(page, "tabs-dark");
    assert.deepEqual(errors, []); await ctx.close();
  }
});

/* The old step 4 ("+ Add an account" / "Skip for now") is gone: Phase 13C.1's step 4 asks about each kind
   of account, and each can be "I don't have any" (phase13c1.test.js, tests 1, 2 and 6). */

test("'A recent payday' fits inside the sheet at 320–430px, and a changed date is saved", { skip }, async () => {
  for (const w of [320, 375, 390, 430]) {
    const { page, errors, ctx } = await open(RICH, { ...phone(w, 760), storage: ALL_DONE });
    if (!(await page.isVisible("#incMore"))) await page.click("[data-inc-more]"); await page.click("[data-edit-person]"); await page.waitForSelector('#sheet [data-f="payday"]');
    const r = await page.$eval('#sheet [data-f="payday"]', e => { const a = e.getBoundingClientRect(), b = e.closest(".bs-field").getBoundingClientRect(), s = e.closest("#sheet"); return [a.left >= b.left - 0.5, a.right <= b.right + 0.5, s.scrollWidth <= s.clientWidth + 1]; });
    assert.deepEqual(r, [true, true, true], `w=${w}`);
    const pay = await page.$eval('#sheet .bs-pay', e => { const a = e.getBoundingClientRect(), b = e.closest(".bs-field").getBoundingClientRect(); return a.right <= b.right + 0.5; });
    assert.ok(pay, `w=${w}: pay row fits`);
    if (w === 320) {
      await page.fill('#sheet [data-f="payday"]', "2026-11-05"); await page.click('#sheet .sheet-head [data-sheet="close"]'); await settle(page);
      assert.equal(Object.values((await fake(page, () => window.__fake.budget)).people)[0].payday, "2026-11-05");
      await shot(page, "after-date");
    }
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test("Compact spacing doesn't add big gaps above Home's greeting or Wealth's cards", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), storage: { ...ALL_DONE, "jm-budget-prefs": JSON.stringify({ density: "compact" }) }, hash: "", waitFor: "#app .home" });
  const gap = (a, b) => page.evaluate(([a, b]) => Math.round(document.querySelector(b).getBoundingClientRect().top - document.querySelector(a).getBoundingClientRect().bottom), [a, b]);
  assert.ok(await gap(".top", ".ho-pay") <= 24, "header to the payday ring"); // (Phase 14: no greeting above it)
  await goTab(page, "networth");
  assert.ok(await gap(".wl-nav", "#app .nw-hero") <= 20, "Wealth switch to card");
  assert.deepEqual(errors, []); await ctx.close();
});
