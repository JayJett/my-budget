/* Phase 13C.2: a budget saved by a newer app is never opened, converted or saved over here.
   Uses the fake Supabase (no real accounts or data). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored, VERSION, FORMAT_BASE } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, settle, fake, publishNewVersion } from "./helpers.js";

setup();
const V4 = toStored(migrate(RICH_V3));
const V5 = { ...V4, version: VERSION + 1, nw: { reviewed: "", accounts: { h1: { id: "h1", name: "House", type: "Property", balance: 650000, pos: 1 } } }, assets: { kept: true } };
const phone = (w = 390, h = 844, colorScheme = "light") => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, colorScheme } });
const two = (first, second = V4) => ({ households: [
  { id: "hh-1", name: "Our budget", role: "owner", budget: first },
  { id: "hh-2", name: "Side budget", role: "owner", budget: second },
] });
const saves = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").length);
const stored = (page, id = "hh-1") => page.evaluate(id => window.__fake.hh(id).budget, id);
/** Make an edit the way the app does, without waiting for it to save. */
const edit = (page, note) => page.evaluate(async note => { const { app, changed } = await import("./js/ui/ctx.js"); app.state.note = note; changed(); }, note);
const drafts = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mb-draft-v2-")).map(k => JSON.parse(localStorage.getItem(k))));

test("opening a budget saved by a newer app: a clear update screen, not the budget; nothing is saved", { skip }, async () => {
  for (const [w, h, scheme] of [[390, 844, "light"], [390, 844, "dark"], [320, 568, "light"]]) {
    const { page, errors, ctx } = await open(null, { ...phone(w, h, scheme), init: two(V5), hash: "", waitFor: "#outdatedTitle" });
    const text = (await page.textContent("#auth")).replace(/\s+/g, " ");
    assert.match(text, /Time to update Moni Money/);
    assert.match(text, /Our budget was saved by a newer version of Moni Money/);
    assert.match(text, /Nothing has been lost/);
    assert.equal(await page.isVisible('[data-auth="update"]'), true);
    assert.equal(await page.isVisible('[data-auth="signout"]'), true);
    assert.equal(await page.isVisible("#app .viewas"), false, "no budget figures are shown");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "outdatedTitle", "focus moves to the message");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "no sideways scroll");
    const box = await page.locator('[data-auth="update"]').boundingBox();
    assert.ok(box.height >= 40 && box.y + box.height <= h, `the Update button is a real tap target, on screen (${w}×${h})`);
    await page.screenshot({ path: join(SHOTS, `p13c2-update-${w}-${scheme}.png`) });
    assert.equal(await saves(page), 0);
    assert.deepEqual(await stored(page), V5, "the newer budget is exactly as it was");
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("mb-cache-v2-"))), false, "and isn't cached on this device");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("another household opens normally from the update screen", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(), init: two(V5), hash: "", waitFor: "#outdatedTitle" });
  await page.click('[data-auth="openhh"][data-id="hh-2"]');
  await page.waitForFunction(() => document.querySelector("#auth").hidden, null, { timeout: 10000 });
  assert.equal(await page.evaluate(async () => (await import("./js/ui/ctx.js")).app.household.id), "hh-2");
  assert.match(await page.textContent("body"), /Side budget/);
  assert.deepEqual(await stored(page), V5);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("someone saves with a newer app while the budget is open: stop, keep the unsent edit here, change nothing", { skip }, async () => {
  const { page, errors, ctx } = await open(V4, phone());
  await settle(page);
  await edit(page, "typed here, not sent yet");
  await page.evaluate(v5 => window.__fake.remote([{ op: "replace", value: v5 }], "u-madi"), V5);
  await page.waitForSelector("#outdatedTitle");
  assert.match(await page.textContent("#auth"), /Changes on this device that hadn’t saved yet are kept here/);
  await page.waitForTimeout(1500); // longer than the save pause
  assert.equal(await saves(page), 0, "the edit was never sent");
  assert.deepEqual(await stored(page), V5);
  const kept = await drafts(page);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].local.note, "typed here, not sent yet");
  assert.equal(kept[0].format, VERSION);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("offline edits are not sent on reconnect if the budget was upgraded meanwhile", { skip }, async () => {
  const { page, errors, ctx } = await open(V4, phone());
  await settle(page);
  await ctx.setOffline(true);
  await edit(page, "made offline");
  await page.waitForTimeout(1200);
  // someone upgrades it while this phone is offline: no live update reaches it
  await page.evaluate(v5 => { const h = window.__fake.households[0]; h.budget = v5; h.seq++; }, V5);
  await ctx.setOffline(false);
  await page.waitForSelector("#outdatedTitle", { timeout: 10000 });
  assert.equal(await saves(page), 0);
  assert.deepEqual(await stored(page), V5);
  assert.equal((await drafts(page))[0].local.note, "made offline");
  assert.deepEqual(errors.filter(e => !/Failed to fetch|ERR_INTERNET_DISCONNECTED/.test(e)), []);
  await ctx.close();
});

test("Update now: with nothing newer to install, it reloads and says so honestly", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(), init: two(V5), hash: "", waitFor: "#outdatedTitle" });
  assert.equal(await page.isVisible("#authMsg"), false);
  const nav = page.waitForEvent("framenavigated");
  await page.click('[data-auth="update"]');
  await nav;
  await page.waitForSelector("#outdatedTitle");
  assert.match(await page.textContent("#authMsg"), /A newer version hasn’t reached this device yet/);
  assert.equal(await saves(page), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Update now installs a newly published version, then reloads into it", { skip }, async () => {
  const { page, errors, ctx } = await open(V4, phone());
  await settle(page);
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 10000 });
  const firstWorker = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.scriptURL + "|" + performance.timeOrigin);
  await page.evaluate(v5 => window.__fake.remote([{ op: "replace", value: v5 }], "u-madi"), V5);
  await page.waitForSelector("#outdatedTitle");
  publishNewVersion();
  const nav = page.waitForEvent("framenavigated", { timeout: 30000 });
  await page.click('[data-auth="update"]');
  await nav;
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
  const after = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { waiting: !!r.waiting, origin: performance.timeOrigin }; });
  assert.equal(after.waiting, false, "the new version took over (nothing left waiting)");
  assert.notEqual(String(after.origin), firstWorker.split("|")[1], "the page reloaded");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("importing a backup made by a newer app is refused, with a clear message; nothing is saved", { skip }, async () => {
  const { page, errors, ctx } = await open(V4, phone());
  await settle(page);
  const before = await saves(page);
  await page.setInputFiles("#importFile", { name: "newer_backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(V5)) });
  await page.waitForFunction(() => /newer version of Moni Money/.test(document.querySelector("#toast").textContent));
  await page.waitForTimeout(1200);
  assert.equal(await saves(page), before);
  assert.deepEqual(await stored(page), V4);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("before the database change (production today): saves fall back once and keep working", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { ...phone(), init: { budget: V4, seq: 0, server: "legacy" } });
  await settle(page);
  await edit(page, "first"); await page.waitForTimeout(100); await settle(page);
  await edit(page, "second"); await page.waitForTimeout(100); await settle(page);
  const calls = await fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").map(c => "p_format" in c.args));
  assert.deepEqual(calls, [true, false, false], "one try with p_format, then the old way");
  assert.equal((await stored(page, "hh-1")).note, "second");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("with the database change: saves say their format, and existing budgets work as before", { skip }, async () => {
  const { page, errors, ctx } = await open(V4, phone());
  await settle(page);
  await edit(page, "saved with a format"); await page.waitForTimeout(100); await settle(page);
  const calls = await fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").map(c => c.args.p_format));
  assert.deepEqual(calls, [VERSION]);
  const s = await stored(page);
  assert.equal(s.note, "saved with a format");
  // Phase 13C.3: the app says it's format 5, but a budget with nothing new in it stays format 4
  // (lazy upgrade), so the version before this app can still open it
  assert.equal(s.version, FORMAT_BASE);
  assert.deepEqual(errors, []);
  await ctx.close();
});
