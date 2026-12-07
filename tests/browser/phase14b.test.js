/* Phase 14B: the contextual + button replaces the scattered "+ Add" buttons, sheets are named by their
   titles, and nothing on any page ends up stuck under the + or the tab bar.
   Uses the fake Supabase and the synthetic RICH_V3 budget (no real accounts or data). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, goTab, fake, closeSheet } from "./helpers.js";
import { investCases } from "./invest-figures.mjs";

setup();
const RICH = toStored(migrate(RICH_V3));
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["home", "budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const phone = (w = 390, h = 844, colorScheme = "light") => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, colorScheme }, storage: ALL_DONE });
const TABS = ["home", "budget", "spending", "goals", "networth"];
const NAMES = { home: "Add to your budget", budget: "Add allocation", spending: "Add expense", goals: "Add goal", networth: "Add asset or debt" };
const fabBox = page => page.locator("#fab").boundingBox();
const stored = page => fake(page, () => window.__fake.budget);
const focusId = page => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
const sheetName = page => page.evaluate(() => { const d = document.querySelector("#sheet"), id = d.getAttribute("aria-labelledby"); return id ? document.getElementById(id)?.textContent.trim() : d.getAttribute("aria-label"); });

test("one round + on each tab: same size and place, no visible words, a name that says what it adds", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "home", waitFor: "#app .home" });
  let first = null;
  for (const t of TABS) {
    if (t !== "home") await goTab(page, t);
    await page.waitForSelector("#fab:not([hidden])");
    assert.equal(await page.getAttribute("#fab", "aria-label"), NAMES[t], t);
    assert.equal((await page.textContent("#fab")).trim(), "", "no visible text");
    const b = await fabBox(page);
    assert.ok(Math.abs(b.width - b.height) < 0.5 && b.width >= 56, `a circle at least 56px (${b.width})`);
    assert.equal(await page.$eval("#fab", e => getComputedStyle(e).borderRadius), "50%");
    if (!first) first = b; else assert.deepEqual([Math.round(b.x), Math.round(b.y)], [Math.round(first.x), Math.round(first.y)], `${t}: same place`);
    const nav = await page.locator("#tabs").boundingBox();
    assert.ok(b.y + b.height <= nav.y - 8, `${t}: sits above the tab bar`);
  }
  // Wealth > Investments and History: nothing to create there, so no +
  for (const t of ["invest", "progress"]) { await goTab(page, t); assert.equal(await page.isVisible("#fab"), false, t); }
  await goTab(page, "networth"); assert.equal(await page.isVisible("#fab"), true);
  assert.deepEqual(errors, []); await ctx.close();
});

test("the old inline add buttons are gone; empty-state starts and suggested expenses stay", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "budget" });
  for (const t of ["budget", "spending", "goals", "networth"]) {
    await goTab(page, t);
    assert.equal(await page.locator("#app [data-acc-new], #app [data-sp-new], #app [data-goal-new], #app [data-nw-new], #app .icon-add, #app .add-row, #app .b-add").count(), 0, t);
  }
  await goTab(page, "spending"); assert.equal(await page.isVisible("#app [data-xp-open]"), true, "Choose suggested expenses is kept");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Budget: + adds an allocation and opens its sheet, named by its title; closing returns focus to +", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "budget" });
  const before = Object.keys((await stored(page)).accounts).length;
  await page.click("#fab"); await page.waitForSelector("#sheet .bsheet [data-l=acc][data-f=name]");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.f), "name", "the name box is ready to type in");
  assert.match(await sheetName(page), /\S/); assert.notEqual(await sheetName(page), "Settings");
  await page.keyboard.type("Holiday fund");
  await closeSheet(page);
  await page.waitForFunction(n => Object.keys(window.__fake.budget.accounts).length === n + 1, before, { timeout: 5000 });
  assert.ok(Object.values((await stored(page)).accounts).some(a => a.name === "Holiday fund"));
  await page.waitForFunction(() => document.activeElement?.id === "fab");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Expenses: + adds a flexible expense (type can be changed in the sheet), same as the old Add expense", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "expenses", waitFor: "#app .sp-page" });
  await page.click("#fab"); await page.waitForSelector("#sheet .bsheet [data-l=sp][data-f=name]");
  const id = await page.getAttribute("#sheet .bsheet [data-l=sp][data-f=name]", "data-i");
  assert.equal(await page.evaluate(async id => (await import("./js/ui/ctx.js")).app.state.spend.find(s => s.id === id).type, id), "Flexible");
  assert.notEqual(await sheetName(page), "Settings");
  await page.keyboard.press("Escape"); await page.waitForSelector("#sheet", { state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.id === "fab");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Goals: + asks which pot pays when there's a choice, then opens the new goal", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "goals", waitFor: "#app .gl-sum" });
  const pick = await page.getAttribute("#fab", "data-goal-new");
  if (pick === "pick") {
    assert.equal(await page.getAttribute("#fab", "aria-haspopup"), "dialog");
    await page.click("#fab"); await page.waitForSelector("#pop [data-pick-goal]");
    assert.match(await page.textContent("#pop"), /Where should the money come from/);
    await page.locator("#pop [data-pick-goal]").first().click();
  } else await page.click("#fab");
  await page.waitForSelector("#sheet[open]");
  assert.notEqual(await sheetName(page), "Settings");
  await page.screenshot({ path: join(SHOTS, "p14b-goal-from-fab.png") });
  assert.deepEqual(errors, []); await ctx.close();
});

test("Wealth > Accounts: + opens Add asset or debt; nothing is saved until Add; focus comes back to +", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "wealth/accounts", waitFor: "#app .nw-main, #app .sp-empty" });
  const before = JSON.stringify((await stored(page)).nw || null);
  await page.click("#fab"); await page.waitForSelector("#sheet [data-wealth-add]");
  assert.match(await sheetName(page), /\S/); assert.notEqual(await sheetName(page), "Settings");
  await page.screenshot({ path: join(SHOTS, "p14b-wealth-add-from-fab.png") });
  await page.keyboard.press("Escape"); await page.waitForSelector("#sheet", { state: "hidden" });
  assert.equal(JSON.stringify((await stored(page)).nw || null), before);
  await page.waitForFunction(() => document.activeElement?.id === "fab");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Investments with nothing invested: a real way to add an investment account (no dead end)", { skip }, async () => {
  const b = investCases(RICH_V3, toStored, migrate).nothing;
  const { page, errors, ctx } = await open(b, { ...phone(), hash: "wealth/investments", waitFor: "#app .iv-hero" });
  assert.equal(await page.isVisible("#app .iv-empty"), true, "the empty state shows");
  {
    await page.click("#app .iv-add"); await page.waitForSelector("#sheet [data-wealth-add]");
    assert.match(await page.textContent("#sheet"), /KiwiSaver|Invest/i);
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test("Home Quick Add: a short menu, keyboard friendly, and every item reaches its create flow", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "home", waitFor: "#app .home" });
  assert.equal(await page.getAttribute("#fab", "aria-haspopup"), "menu");
  assert.equal(await page.getAttribute("#fab", "aria-expanded"), "false");
  await page.click("#fab"); await page.waitForSelector("#fabMenu:not([hidden])");
  assert.equal(await page.getAttribute("#fab", "aria-expanded"), "true");
  assert.deepEqual(await page.$$eval("#fabMenu [role=menuitem]", e => e.map(x => x.textContent.trim())), ["Expense", "Goal", "Allocation", "Asset or debt"]);
  for (const h of await page.$$eval("#fabMenu [role=menuitem]", e => e.map(x => x.getBoundingClientRect().height))) assert.ok(h >= 48, "each item is a real tap target");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent.trim()), "Expense", "focus moves into the menu");
  await page.keyboard.press("ArrowDown"); assert.equal(await page.evaluate(() => document.activeElement?.textContent.trim()), "Goal");
  await page.keyboard.press("End"); assert.equal(await page.evaluate(() => document.activeElement?.textContent.trim()), "Asset or debt");
  await page.keyboard.press("ArrowDown"); assert.equal(await page.evaluate(() => document.activeElement?.textContent.trim()), "Expense", "wraps around");
  await page.screenshot({ path: join(SHOTS, "p14b-home-quickadd.png") });
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#fabMenu"), false); assert.equal(await focusId(page), "fab", "Escape returns to +");
  // outside tap closes without doing anything
  await page.click("#fab"); await page.mouse.click(30, 200); assert.equal(await page.isVisible("#fabMenu"), false);
  const go = async (label, tab, wait) => {
    await page.click('[data-tab="home"]'); await page.waitForSelector("#app .home");
    await page.click("#fab"); await page.click(`#fabMenu [role=menuitem]:has-text("${label}")`);
    await page.waitForSelector(`[data-tab="${tab}"][aria-selected="true"]`);
    await page.waitForSelector(wait);
  };
  await go("Expense", "spending", "#sheet .bsheet [data-l=sp][data-f=name]"); await page.keyboard.press("Escape");
  await go("Allocation", "budget", "#sheet .bsheet [data-l=acc][data-f=name]"); await page.keyboard.press("Escape");
  await go("Asset or debt", "networth", "#sheet [data-wealth-add]"); await page.keyboard.press("Escape");
  await go("Goal", "goals", "#pop [data-pick-goal], #sheet[open]");
  assert.deepEqual(errors, []); await ctx.close();
});

test("viewers never see the +, on any tab", { skip }, async () => {
  const init = { households: [{ id: "hh-1", name: "Mum’s budget", role: "viewer", budget: RICH }] };
  const { page, errors, ctx } = await open(null, { ...phone(), init, hash: "home", waitFor: "#app .home" });
  await page.waitForFunction(() => document.querySelector("#saveText").textContent === "View only");
  for (const t of TABS) { if (t !== "home") await goTab(page, t); assert.equal(await page.isVisible("#fab"), false, t); }
  assert.equal(await page.evaluate(() => document.body.classList.contains("fab-on")), false);
  assert.deepEqual(errors, []); await ctx.close();
});

test("reorder mode hides the + until Done", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "wealth/accounts", waitFor: "#app .nw-main" });
  await page.click("#app [data-reorder]"); await page.waitForFunction(() => document.querySelector("#fab").hidden);
  await page.click("#app [data-reorder]"); await page.waitForSelector("#fab:not([hidden])");
  assert.deepEqual(errors, []); await ctx.close();
});

test("switching household updates the +: hidden in a view-only household, back in your own", { skip }, async () => {
  const init = { households: [
    { id: "hh-1", name: "Our budget", role: "owner", budget: RICH },
    { id: "hh-2", name: "Mum’s budget", role: "viewer", budget: RICH },
  ] };
  const { page, errors, ctx } = await open(null, { ...phone(), init, hash: "goals", waitFor: "#app .gl-sum" });
  assert.equal(await page.isVisible("#fab"), true);
  const sw = async id => {
    await page.click("#hhBtn"); await page.waitForSelector("#hhPop"); await page.click(`#hhPop [data-switch="${id}"]`);
    await page.waitForFunction(async id => (await import("./js/ui/ctx.js")).app.household?.id === id, id, { timeout: 10000 });
    await page.waitForSelector("#app .gl-sum, #app .home, #app .viewas");
  };
  await sw("hh-2"); await page.waitForFunction(() => document.querySelector("#fab").hidden);
  await sw("hh-1"); await page.waitForSelector("#fab:not([hidden])");
  assert.deepEqual(errors, []); await ctx.close();
});

test("each sheet is announced by its own title", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...phone(), hash: "budget" });
  const acc = await page.$eval("#app [data-edit-acc]", e => e.dataset.editAcc);
  await page.click(`[data-edit-acc="${acc}"]`); await page.waitForSelector("#sheet[open]");
  const h = await page.$eval("#sheet", d => (d.querySelector(".sheet-head h2, .sheet-head h3") || d.querySelector("h2, h3")).textContent.trim());
  assert.equal(await sheetName(page), h);
  await closeSheet(page);
  await goTab(page, "spending"); await page.click("#app [data-xp-open]"); await page.waitForSelector("#sheet[open]");
  const h2 = await page.$eval("#sheet", d => (d.querySelector(".sheet-head h2, .sheet-head h3") || d.querySelector("h2, h3")).textContent.trim());
  assert.equal(await sheetName(page), h2); assert.notEqual(h2, h);
  assert.deepEqual(errors, []); await ctx.close();
});

/* Positioning: at the bottom of every page, nothing you can read or tap is under the + or the tab bar.
   Run at the four phone widths and with larger text (130%). */
for (const [w, h, big] of [[320, 568, false], [375, 667, false], [390, 844, false], [430, 932, false], [320, 568, true], [390, 844, true], [768, 1024, false], [1280, 900, false]]) {
  test(`${w}px${big ? ", larger text" : ""}: at the bottom of each tab nothing is hidden under the + or the tab bar`, { skip }, async () => {
    const { page, errors, ctx } = await open(RICH, { ...phone(w, h), hash: "home", waitFor: "#app .home" });
    if (big) await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; dispatchEvent(new Event("resize")); });
    for (const t of TABS) {
      if (t !== "home") await goTab(page, t);
      await page.waitForSelector("#fab:not([hidden])");
      // open every collapsible section too, so the longest version of the page is checked
      await page.evaluate(() => { document.querySelectorAll("#app details").forEach(d => { d.open = true; }); scrollTo(0, document.documentElement.scrollHeight); });
      await page.waitForTimeout(80);
      const r = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(), fab = box(document.querySelector("#fab")), nav = box(document.querySelector("#tabs"));
        const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const els = [...document.querySelectorAll("#app button, #app a, #app summary, #app input, #app select, #app .amt, #app .ind-amount, #app [class*='amt'], #app li, #app h2, #app h3, #app p")]
          .filter(e => { const b = box(e); return b.width > 0 && b.height > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true }) && b.bottom > 0 && b.top < innerHeight; }); // closed <details> content is not on screen
        return {
          underFab: els.filter(e => hit(box(e), fab)).map(e => e.className + ":" + e.textContent.trim().slice(0, 30)),
          underNav: els.filter(e => hit(box(e), nav)).map(e => e.className + ":" + e.textContent.trim().slice(0, 30)),
          fabAboveNav: fab.bottom <= nav.top, onScreen: fab.right <= innerWidth && fab.left >= 0,
          sideways: document.documentElement.scrollWidth > innerWidth + 1,
        };
      });
      assert.deepEqual(r.underFab, [], `${t}: nothing under the +`);
      assert.deepEqual(r.underNav, [], `${t}: nothing under the tab bar`);
      assert.ok(r.fabAboveNav && r.onScreen, `${t}: + above the tab bar, on screen`);
      assert.equal(r.sideways, false, `${t}: no sideways scroll`);
      if (w === 320 && !big) await page.screenshot({ path: join(SHOTS, `p14b-320-bottom-${t}.png`) });
    }
    assert.deepEqual(errors, []); await ctx.close();
  });
}

/* Screenshots for review: the + on each tab, light and dark. */
for (const scheme of ["light", "dark"]) {
  test(`screenshots: the + on each tab (${scheme})`, { skip }, async () => {
    const { page, errors, ctx } = await open(RICH, { ...phone(390, 844, scheme), hash: "home", waitFor: "#app .home" });
    for (const t of TABS) {
      if (t !== "home") await goTab(page, t);
      await page.waitForSelector("#fab:not([hidden])"); await page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); }); await page.mouse.move(5, 5); await page.waitForTimeout(150); // no leftover hover tooltip
      await page.screenshot({ path: join(SHOTS, `p14b-fab-${t}-${scheme}.png`) });
    }
    await page.click('[data-tab="home"]'); await page.click("#fab"); await page.waitForSelector("#fabMenu:not([hidden])");
    await page.screenshot({ path: join(SHOTS, `p14b-quickadd-${scheme}.png`) });
    assert.deepEqual(errors, []); await ctx.close();
  });
}
