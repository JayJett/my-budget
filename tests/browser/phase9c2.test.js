/* Phase 9C.2: mobile polish. The tour's last stop stays on screen; setup ends on "Show me around" and
   needs each earner's last payday; the Expenses empty state; doughnuts that aren't clipped; a quieter
   expense check; live updates paused without moving the page; no tab note; the Goals hero. Uses the
   fake Supabase (no real accounts or data). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored, blankBudget } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, fake, completeSetup } from "./helpers.js";

setup();
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const phone = (w = 390, h = 844) => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } });
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p9c2-${name}.png`) });
const tab = (page, t) => page.evaluate(t => document.querySelector(`#tabs [data-tab="${t}"]`).click(), t);
const rich = () => toStored(migrate(RICH_V3));
function solo(spend = []) {
  const S = blankBudget({ name: "Jarden", mode: "solo" }), p = S.people[0]; p.pay = 2000; p.payday = "2026-11-05";
  const sh = { spending: 0.5, emergency: 0.1, goals: 0.2, invest: 0.2 };
  S.accounts.forEach(a => { if (sh[a.role] != null) a.split[p.id] = sh[a.role]; });
  S.spend = spend; return toStored(S);
}

test("tour: the last Budget stop (your initial) is lit and its card fully on screen, even scrolled down", { skip }, async () => {
  for (const [w, h] of [[320, 568], [390, 844]]) {
    const { page, errors, ctx } = await open(rich(), { ...phone(w, h), hash: "budget", waitFor: "#app .b-income" });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.evaluate(async () => { const { app } = await import("./js/ui/ctx.js"); app.startTour("budget"); });
    await page.waitForSelector(".tour:not([hidden]) .tour-card");
    for (let k = 0; k < 5; k++) { await page.click('.tour [data-tour="next"]'); await page.waitForTimeout(120); }
    await page.waitForFunction(() => /Your settings/.test(document.querySelector(".tour-card").textContent));
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const box = e => e.getBoundingClientRect(), me = box(document.querySelector("#menuBtn")), spot = box(document.querySelector(".tour-spot")), card = box(document.querySelector(".tour-card"));
      return { meOn: me.top >= 0 && me.bottom <= innerHeight, lit: spot.left <= me.left + 1 && spot.right >= me.right - 1 && spot.top <= me.top + 1 && spot.bottom >= me.bottom - 1,
        cardIn: card.top >= 0 && card.bottom <= innerHeight && card.left >= 0 && card.right <= innerWidth, overlap: !(card.bottom <= me.top || card.top >= me.bottom || card.right <= me.left || card.left >= me.right),
        sticky: !document.documentElement.classList.contains("scroll-locked") };
    });
    assert.deepEqual(r, { meOn: true, lit: true, cardIn: true, overlap: false, sticky: true }, `${w}×${h}`);
    if (w === 390) await shot(page, "tour-last");
    assert.match(await page.textContent(".tour-card"), /Tap your initial for your profile, appearance, reminders and tours/);
    await page.click('.tour [data-tour="next"]'); await page.waitForSelector(".tour", { state: "hidden" });
    assert.deepEqual(errors, [], `${w}`); await ctx.close();
  }
});

/** Phase 13C.1 setup, as far as step 2, for a household that exists but has no budget yet. */
async function toIncome(page, mode = "solo") {
  await page.check(`input[name="sumode"][value="${mode}"]`);
  await page.fill('[data-su="name.0"]', "Jarden"); if (mode === "with") await page.fill('[data-su="name.1"]', "Madi");
  await page.click('.su-foot [data-sa="next"]'); await page.waitForSelector('.su[data-stage="2"]');
}
const clock = new Date(2026, 11, 4, 12);

test("setup: pay needs its own last payday (today or earlier); the end offers the Payday Playbook first", { skip }, async () => {
  const { page, errors, ctx } = await open({}, { ...phone(), storage: ALL_DONE, hash: "", waitFor: ".su", clock });
  await toIncome(page);
  assert.match(await page.textContent(".su-body"), /Last payday/);
  await page.fill('[data-su="pay.0"]', "2000"); await page.check('input[name="sufreq0"][value="fortnightly"]');
  await page.click('.su-foot [data-sa="next"]');
  assert.match(await page.textContent(".su-body"), /Add the date you were last paid/);
  assert.equal(await page.getAttribute(".su", "data-stage"), "2", "not past step 2 without it");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.su), "payday.0", "the date box gets focus");
  await shot(page, "payday-needed");
  await page.fill('[data-su="payday.0"]', "2026-12-20"); await page.click('.su-foot [data-sa="next"]');
  assert.match(await page.textContent(".su-body"), /today or earlier/, "a payday in the future isn't a last payday");
  await page.fill('[data-su="payday.0"]', "2026-11-05"); await page.locator('[data-su="payday.0"]').blur();
  assert.doesNotMatch(await page.textContent(".su-body"), /Add the date|today or earlier/, "the message goes once a good date is in");
  assert.equal(await page.evaluate(() => { const i = document.querySelector('[data-su="payday.0"]'), r = i.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; }), true, "the date box fits");
  await completeSetup(page, { to: "done" });
  assert.equal((await page.textContent('.su-foot [data-sa="playbook"]')).trim(), "Open my Payday Playbook");
  await shot(page, "done");
  await page.click('.su-foot [data-sa="home"]'); await page.waitForSelector("#app .home");
  assert.equal(await page.isVisible(".tour:not([hidden])"), false, "opening the app doesn't start a tour");
  assert.equal(Object.values((await fake(page, () => window.__fake.budget)).people)[0].payday, "2026-11-05");
  assert.deepEqual(errors, []); await ctx.close();
});

test("setup: two earners each need their own date (never copied over); a partner adding pay later needs none", { skip }, async () => {
  const { page, errors, ctx } = await open({}, { ...phone(), storage: ALL_DONE, hash: "", waitFor: ".su", clock });
  await toIncome(page, "with");
  await page.fill('[data-su="pay.0"]', "2000"); await page.check('input[name="sufreq0"][value="fortnightly"]'); await page.fill('[data-su="payday.0"]', "2026-11-05");
  await page.fill('[data-su="pay.1"]', "1200"); await page.check('input[name="sufreq1"][value="fortnightly"]');
  await page.click('.su-foot [data-sa="next"]');
  assert.equal(await page.locator('.su-body [aria-invalid="true"]').count(), 1, "only Madi's date is missing");
  assert.match(await page.textContent(".su-body"), /Add the date Madi was last paid/);
  assert.equal(await page.inputValue('[data-su="payday.1"]'), "", "Jarden's date isn't copied over");
  await page.fill('[data-su="payday.1"]', "2026-11-06");
  await page.click('.su-foot [data-sa="next"]'); await page.waitForSelector('.su[data-stage="3"]');
  // Madi will add their pay later: no date asked for
  await page.click('.su-back'); await page.waitForSelector('.su[data-stage="2"]');
  await page.fill('[data-su="pay.1"]', ""); await page.fill('[data-su="payday.1"]', "");
  await page.check('input[data-su="later.1"]');
  await page.click('.su-foot [data-sa="next"]'); await page.waitForSelector('.su[data-stage="3"]');
  assert.deepEqual(errors, []); await ctx.close();
});

test("Expenses empty state: suggestions and the + (Add expense) remain easy to reach", { skip }, async () => {
  for (const w of [320, 390]) {
    const { page, errors, ctx } = await open(solo(), { ...phone(w, 760), storage: ALL_DONE, hash: "expenses", waitFor: "#app .sp-empty" });
    const r = await page.evaluate(() => { const b = document.querySelector(".sp-empty [data-xp-open]").getBoundingClientRect(), l = document.querySelector("#fab[data-sp-new]").getBoundingClientRect(), c = document.querySelector(".sp-empty").getBoundingClientRect();
      return { above: !(l.left < b.right && l.right > b.left && l.top < b.bottom && l.bottom > b.top), inside: b.left >= c.left && b.right <= c.right && l.left >= 0 && l.right <= innerWidth, tall: b.height >= 44 && l.height >= 44 }; });
    assert.deepEqual(r, { above: true, inside: true, tall: true }, `${w}`); // above: the + never covers the suggestions button
    if (w === 320) await shot(page, "empty-320");
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test("doughnuts: the whole ring fits inside its box", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone(), storage: ALL_DONE, hash: "wealth/accounts", waitFor: "#nwBreakdown > summary" });
  await page.click("#nwBreakdown > summary");
  await page.waitForSelector("#nwBar svg");
  const r = await page.evaluate(() => [...document.querySelectorAll("#nwBar .mini-donut circle")].map(c => Number(c.getAttribute("r")) + Number(c.getAttribute("stroke-width")) / 2));
  assert.ok(r.length && r.every(x => x <= 18), "ring outer edge within the 36-unit box");
  assert.deepEqual(errors, []); await ctx.close();
});

test("expense check: nothing to break down without expenses; opened, two numbers then 'More detail'", { skip }, async () => {
  const a = await open(solo([{ id: "e1", name: "Internet", type: "Fixed", amount: null, period: "Month", notes: "", due: null, aside: null, pos: 1 }]), { ...phone(), storage: ALL_DONE, hash: "budget", waitFor: "#planCheck" });
  assert.match(await a.page.textContent("#planCheck .pc-main"), /Add amounts to check your expenses\s*1 expense needs an amount/);
  assert.equal(await a.page.locator("#planCheck [data-pc-toggle]").count(), 0, "no breakdown to open");
  await a.page.click("#planCheck .pc-act"); await a.page.waitForSelector('#sheet [data-l="sp"][data-i="e1"]');
  await a.ctx.close();
  const { page, errors, ctx } = await open(solo([{ id: "e1", name: "Rent", type: "Fixed", amount: 900, period: "Fortnight", notes: "", due: null, aside: null, pos: 1 }]), { ...phone(), storage: ALL_DONE, hash: "budget", waitFor: "#planCheck" });
  await page.click("#planCheck [data-pc-toggle]");
  assert.match(await page.textContent("#planCheck .pc-sum"), /Entered expenses\s*\$900\/fn\s*Budget for them\s*\$1,000\/fn/);
  assert.equal(await page.isVisible("#planCheck .pc-deep .ib"), false, "where pay goes waits behind 'More detail'");
  await page.click("#planCheck .pc-deep summary");
  assert.equal(await page.isVisible("#planCheck .pc-deep .ib"), true);
  await page.$eval("#planCheck", e => e.scrollIntoView()); await shot(page, "check-open");
  assert.deepEqual(errors, []); await ctx.close();
});

test("live updates paused: no banner, nothing moves; the dot explains and reconnects; a failed save still speaks up", { skip }, async () => {
  const { page, errors, ctx } = await open(solo(), { ...phone(), storage: ALL_DONE, hash: "budget", waitFor: "#planCheck" });
  await page.waitForFunction(() => document.querySelector("#saveText").textContent === "Saved");
  const y0 = await page.$eval("#app .b-income", e => e.getBoundingClientRect().top);
  await fake(page, () => { window.__fake.liveDown = true; window.__fake.live("CHANNEL_ERROR"); });
  await page.waitForSelector("#saveState.paused");
  assert.equal(await page.isVisible("#conn"), false, "no banner");
  assert.equal(await page.$eval("#app .b-income", e => e.getBoundingClientRect().top), y0, "the page didn't move");
  assert.equal(await page.textContent("#saveText"), "Live updates paused");
  await page.click("#saveState"); await page.waitForSelector(".live-pop");
  assert.match(await page.textContent(".live-pop"), /Live updates paused[\s\S]*Your changes still save/);
  await shot(page, "live-paused");
  const n0 = await fake(page, () => window.__fake.subscribes);
  await fake(page, () => { window.__fake.liveDown = false; });
  await page.click('.live-pop [data-live="retry"]');
  await page.waitForFunction(() => !document.querySelector("#saveState.paused"));
  assert.ok((await fake(page, () => window.__fake.subscribes)) > n0, "it subscribed again");
  // a save that fails is said out loud, not just a dot
  await fake(page, () => { window.__fake.failNext = 5; });
  await page.click('[data-edit-acc="js"]'); await page.waitForSelector('#sheet [data-f="name"]');
  await page.fill('#sheet [data-f="name"]', "Bills");
  await page.waitForSelector("#toast.on", { timeout: 10000 });
  assert.match(await page.textContent("#toast"), /didn’t save yet/);
  assert.deepEqual(errors.filter(e => !/Failed to fetch/.test(e)), []); await ctx.close();
});

test("no note box at the end of Budget; an existing note is kept, tucked away; Goals hero shows the count beside the saved amount", { skip }, async () => {
  const a = await open(solo(), { ...phone(), storage: ALL_DONE, hash: "budget", waitFor: "#app .b-income" });
  assert.equal(await a.page.locator("#app .note-input").count(), 0);
  await a.ctx.close();
  const S = rich(); S.note = "Remember the rates rise";
  const { page, errors, ctx } = await open(S, { ...phone(), storage: ALL_DONE, hash: "budget", waitFor: "#app .b-income" });
  assert.equal(await page.isVisible("#app .note-input"), false, "tucked away");
  await page.click("#app .b-note-old summary");
  assert.equal(await page.inputValue("#app .note-input"), "Remember the rates rise");
  assert.equal((await fake(page, () => window.__fake.budget)).note, "Remember the rates rise", "kept as it is");
  await tab(page, "goals"); await page.waitForSelector("#app .gl-sum .ind-amount");
  assert.match(await page.textContent(".gl-sum"), /^\$13,200 saved/); // (Phase 14: "$X saved" beside the title)
  assert.ok(await page.locator(".gl-sum .ind-amount").isVisible());

  assert.deepEqual(errors, []); await ctx.close();
});
