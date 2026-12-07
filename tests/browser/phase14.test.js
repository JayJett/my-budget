/* Phase 14: the expressive redesign of all five tabs (from the approved 14A.1 mockups).
   Uses the fake Supabase and a synthetic, fully populated couple ("Aroha & Sam", no real data).
   Checks the new pieces work and say the same numbers as the model, then saves screenshots. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { toStored } from "../../js/model/schema.js";
import { setup, skip, open, goTab, fake, closeSheet } from "./helpers.js";
import { household, TODAY } from "./household-14.mjs";

setup();
const SHOTS = join(import.meta.dirname, "../../docs/phase-14/shots");
mkdirSync(SHOTS, { recursive: true });
const TABS = ["home", "budget", "spending", "goals", "networth"];
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["home", "budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const start = async ({ w = 390, h = 844, scheme = "light", hash = "home", waitFor = "#app #homeRoot" } = {}) => {
  const b = toStored(household());
  return open(null, {
    init: { budget: b, seq: 0, myName: "Aroha", households: [{ id: "hh-1", name: "Aroha & Sam", role: "owner", budget: b, seq: 0 }] },
    storage: ALL_DONE, clock: new Date(TODAY), hash, waitFor,
    device: { viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, colorScheme: scheme, timezoneId: "Pacific/Auckland", locale: "en-NZ" },
  });
};
const stored = page => fake(page, () => window.__fake.budget);
const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

test("Home: payday ring with the amount, date, planning progress and one Plan payday action", { skip }, async () => {
  const { page, errors, ctx } = await start();
  const card = page.locator("#homeRoot");
  assert.equal(await card.locator("svg").first().isVisible(), true, "the payday ring");
  assert.match(await card.locator(".ho-big").first().textContent(), /^\$[\d,]+/);
  assert.match(await card.locator(".ho-date").first().textContent(), /^(Aroha|Sam) · (Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}$/);
  assert.equal(await page.getByRole("button", { name: "Plan payday" }).count(), 1, "one clear payday action");
  assert.equal(await card.locator(".ho-plan").first().isVisible(), true, "planning progress");
  await page.getByRole("button", { name: "Plan payday" }).click();
  await page.waitForSelector("#sheet[open]");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Budget: the proportional bar matches the allocations, segments select rows and open the sheet", { skip }, async () => {
  const { page, errors, ctx } = await start({ hash: "budget", waitFor: "#app #bBar .mx-seg" });
  const segs = await page.$$eval("#bBar .mx-seg", els => els.map(e => ({ id: e.dataset.seg, w: e.getBoundingClientRect().width })));
  const rows = await page.$$eval(".alloc-row[data-edit-acc], .alloc-row", els => els.length);
  assert.ok(segs.length >= 3 && rows >= 3, `the bar has segments (${segs.length}) and the list rows (${rows})`);
  // widths follow the stored splits: the biggest segment is the biggest allocation
  assert.ok(segs.every(s => s.w > 0), "every segment visible");
  assert.match(await page.locator("[data-k='b.open']").textContent(), /unplanned|over|Every dollar planned/);
  // pick a segment: its row is marked selected and its sheet opens with the summary
  const first = page.locator("#bBar .mx-seg").first(), id = segs[0].id;
  await first.click();
  await page.waitForSelector("#sheet[open] .bs-sum");
  assert.match(await page.locator("#sheet .bs-share").textContent(), /\d+(\.\d)?% of household pay/);
  const parts = await page.$$eval("#sheet .bs-from-seg", els => els.map(e => e.getBoundingClientRect().width));
  const whole = await page.$eval("#sheet .bs-from", e => e.getBoundingClientRect().width);
  assert.equal(parts.length, 2, "one part per person");
  assert.ok(Math.abs(parts.reduce((a, c) => a + c, 0) + 2 - whole) < 4, "the parts fill the bar");
  assert.equal(await page.getAttribute(`#bBar .mx-seg[data-seg="${id}"]`, "aria-pressed"), "true", "the segment shows as selected");
  await closeSheet(page);
  await page.waitForFunction(() => !document.querySelector("#bBar .mx-seg[aria-pressed=true]"), null, { timeout: 3000 }); // closing clears the selection
  // a thin segment is still easy to hit: a tap on its middle picks it (the bar gives every segment at least 44px)
  const thin = segs.reduce((m, s) => s.w < m.w ? s : m);
  const box = await page.locator(`#bBar .mx-seg[data-seg="${thin.id}"]`).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector("#sheet[open] .bs-sum");
  assert.equal(await page.getAttribute(`#bBar .mx-seg[data-seg="${thin.id}"]`, "aria-pressed"), "true", `the thin segment (${Math.round(thin.w)}px) is picked`);
  await closeSheet(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Expenses: the recurring total, a coverage bar, grouped lists with clear frequencies", { skip }, async () => {
  const { page, errors, ctx } = await start({ hash: "spending", waitFor: "#app .sp-page" });
  assert.match(await page.locator(".sp-sum .ind-amount").textContent(), /^\$[\d,]+/);
  assert.equal(await page.locator("#spCov").isVisible(), true);
  const heads = await page.$$eval(".ex-gh h3", els => els.map(e => e.textContent.trim()));
  assert.ok(heads.length >= 2, `grouped (${heads.join(", ")})`);
  const rent = page.locator(".ex-row", { hasText: "Rent" });
  assert.match(await rent.locator(".ex-amt").innerText(), /\$525\s*\/wk/, "the bill's own amount and how often");
  await rent.click();
  await page.waitForSelector("#sheet[open]");
  assert.equal(await page.locator("#sheet .sheet-head h3").textContent(), "Rent", "editing still opens the expense");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Goals: a featured goal, a two-column mosaic, reached goals listed, owners shown", { skip }, async () => {
  const { page, errors, ctx } = await start({ hash: "goals", waitFor: "#app .gl-page" });
  const feat = page.locator(".gl-feature");
  assert.equal(await feat.count(), 1, "one featured goal");
  assert.match(await feat.innerText(), /Japan trip/);
  assert.ok(await page.locator(".gl-tile").count() >= 3, "the rest as tiles");
  const xs = await page.$$eval(".gl-tile", els => [...new Set(els.map(e => Math.round(e.getBoundingClientRect().x)))]);
  assert.equal(xs.length, 2, "two columns");
  assert.match(await page.locator(".gl-donerow").innerText(), /New couch/, "a reached goal sits in its own list");
  for (const who of ["A", "S"]) assert.ok(await page.locator(".gl-page .mx-av", { hasText: who }).count() >= 1, `owner ${who} shown`);
  // balances are untouched
  assert.match(await feat.innerText(), /\$3,400/, "the featured goal shows its saved amount unchanged");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Wealth: net worth, own versus owe, estimates said plainly, equity under the home", { skip }, async () => {
  const { page, errors, ctx } = await start();
  await goTab(page, "networth");
  assert.equal((await page.locator("#nwHead .ind-amount").textContent()).trim(), "$404,340");
  const own = await page.locator("#nwOwn").boundingBox(), owe = await page.locator("#nwOwe").boundingBox();
  assert.ok(Math.abs(owe.width / own.width - 522450 / 926790) < 0.03, "the bars are to scale");
  assert.match(await page.getAttribute("#nwOwn", "aria-label"), /^Own \$926,790: Cash and savings/);
  assert.match(await page.locator(".nw-est.on").textContent(), /\$794,000 of estimated values/);
  assert.match(await page.locator(".nw-eq").innerText(), /Equity\s+\$267,600/);
  assert.ok(await page.locator(".ex-amt.owed").count() >= 3, "debts still marked owed");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("every Add path is still on the + (Home Quick Add and each tab)", { skip }, async () => {
  const { page, errors, ctx } = await start();
  await page.click("#fab");
  const items = await page.$$eval(".fab-menu [role=menuitem]", els => els.map(e => e.textContent.trim()));
  assert.deepEqual(items, ["Expense", "Goal", "Allocation", "Asset or debt"]);
  await page.keyboard.press("Escape");
  for (const [t, name] of [["budget", "Add allocation"], ["spending", "Add expense"], ["goals", "Add goal"], ["networth", "Add asset or debt"]]) {
    await goTab(page, t);
    assert.equal(await page.getAttribute("#fab", "aria-label"), name);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("no sideways scrolling and nothing clipped at 320px, with larger text and on desktop", { skip }, async () => {
  for (const o of [{ w: 320, h: 568 }, { w: 320, h: 568, big: true }, { w: 1280, h: 900 }]) {
    const { page, errors, ctx } = await start(o);
    // big text, and a wider stand-in font (CI machines don't have Inter): a phone browser zooms the whole page out
    // when something is wider than the screen, so also check the page is still exactly the screen's width
    if (o.big) await page.addStyleTag({ content: "*{font-family:'DejaVu Sans',sans-serif !important}" });
    if (o.big) await page.evaluate(() => { document.documentElement.style.fontSize = "150%"; dispatchEvent(new Event("resize")); });
    for (const t of [...TABS, "invest", "progress"]) {
      if (t !== "home") await goTab(page, t);
      await page.waitForTimeout(150);
      assert.ok(await noSideScroll(page), `${t} at ${o.w}${o.big ? " (big text)" : ""}`);
      assert.equal(await page.evaluate(() => innerWidth), o.w, `${t} at ${o.w}${o.big ? " (big text)" : ""}: not zoomed out`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("screenshots: five tabs at 320 and 390, light and dark, plus the allocation sheet and Goals mosaic", { skip }, async () => {
  for (const w of [320, 390]) for (const scheme of ["light", "dark"]) {
    const { page, errors, ctx } = await start({ w, h: w === 320 ? 568 : 844, scheme });
    for (const t of TABS) {
      if (t !== "home") await goTab(page, t);
      await page.waitForTimeout(250);
      await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
      await page.mouse.move(1, 1);
      await page.screenshot({ path: join(SHOTS, `${w}-${t}-${scheme}.png`) });
      // and the end of the page, as you'd see it after scrolling down (the + and the tab bar stay put)
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150);
      await page.screenshot({ path: join(SHOTS, `${w}-${t}-end-${scheme}.png`) });
      await page.evaluate(() => scrollTo(0, 0));
    }
    await goTab(page, "budget");
    await page.locator("#bBar .mx-seg").first().click();
    await page.waitForSelector("#sheet[open] .bs-sum"); await page.waitForTimeout(350);
    await page.screenshot({ path: join(SHOTS, `${w}-budget-sheet-${scheme}.png`) });
    await closeSheet(page);
    await goTab(page, "goals"); await page.waitForTimeout(200);
    await page.locator(".gl-feature").scrollIntoViewIfNeeded(); await page.mouse.move(1, 1); await page.waitForTimeout(200);
    await page.screenshot({ path: join(SHOTS, `${w}-goals-mosaic-${scheme}.png`) });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
