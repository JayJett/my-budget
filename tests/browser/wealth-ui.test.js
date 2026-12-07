/* Phase 13C.3 Stage C: the Wealth interface for assets and liabilities. Synthetic households only
   (tests/wealth-fixtures.js); every figure is checked against the hand-worked totals there. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { toStored } from "../../js/model/schema.js";
import { HOUSEHOLDS } from "../wealth-fixtures.js";
import { setup, skip, SHOTS, open, settle, fake, goTab, setField, closeSheet, editNetWorth } from "./helpers.js";

setup();
const B = k => toStored(HOUSEHOLDS[k]());
const saved = page => fake(page, () => window.__fake.budget);
const writes = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").length);
const text = (page, k) => page.textContent(`[data-k="${k}"]`);
const nwTab = async (budget, o = {}) => { const r = await open(budget, o); await settle(r.page); await goTab(r.page, "networth"); return r; };
const today = page => page.evaluate(async () => { const { app } = await import("./js/ui/ctx.js"); const d = app.today; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
const sheetGone = page => page.waitForSelector("#sheet", { state: "hidden" });

test("a couple with a home, mortgages, KiwiSaver and a car: every total, estimate, equity and label", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("couple"), { width: 390 });
  assert.equal(await text(page, "nw.kick"), "Net worth");
  assert.equal(await text(page, "nw.net"), "$316,050.18");
  assert.equal(await text(page, "nw.assets"), "$885,890.18"); assert.equal(await text(page, "nw.debt"), "$569,840");
  assert.equal(await text(page, "nw.est"), "Includes $794,000 of estimated values");
  assert.equal(await page.isVisible(".nw-inc"), false, "nothing missing: no incomplete notice");
  assert.deepEqual(await page.$$eval(".ex-gh h3", els => els.map(e => e.textContent)), ["Cash and savings", "Investments and KiwiSaver", "Property", "Other assets", "Owed"]);
  assert.deepEqual([await text(page, "nw.grp.prop"), await text(page, "nw.grp.other"), await text(page, "nw.grp.debt")], ["$780,000", "$14,000", "$569,840"]);
  // rows: Est. tags, kinds, valuation month, mortgage → property, owner labels only
  assert.equal(await page.locator('[data-edit-nw="h1"] .nw-tag').count(), 1);
  assert.equal(await page.locator('[data-edit-nw="e1"] .nw-tag').count(), 0, "a known balance has no Est. tag");
  assert.equal(await text(page, "nw.h1.sub"), "Home · valued Oct 2026");
  assert.equal(await text(page, "nw.c1.sub"), "Vehicle");
  assert.equal(await text(page, "nw.t1.sub"), "Term deposit");
  assert.equal(await text(page, "nw.m1.sub"), "Mortgage · Our home");
  assert.equal(await text(page, "nw.d1.sub"), "Student loan");
  assert.equal(await page.textContent('[data-edit-nw="d1"] .nw-owner'), "Gus");
  assert.equal(await page.textContent('[data-edit-nw="h1"] .nw-owner'), "Shared");
  // equity: value − linked mortgages, shown under the home, never added to a total
  assert.equal(await text(page, "nw.h1.eq.v"), "$780,000");
  assert.equal(await text(page, "nw.h1.eq.ml"), "Mortgages (2)");
  assert.equal(await text(page, "nw.h1.eq.o"), "−$550,400");
  assert.equal(await text(page, "nw.h1.eq.e"), "$229,600");
  assert.match(await page.getAttribute('[data-k="nw.h1.eq.bar"]', "style"), /width: 29\.43\d*%/);
  // the doughnut includes property and the car
  await page.click("#nwBreakdown > summary");
  assert.match(await page.getAttribute("#nwBar svg", "aria-label"), /Property \d+%, Other asset \d+%$/);
  // household view only: no personal totals or ownership percentages anywhere
  assert.doesNotMatch(await page.textContent("#app"), /Gus’s (net worth|equity)|% owned|ownership|NaN|undefined|Infinity/i);
  await page.screenshot({ path: join(SHOTS, "wealth-couple-390.png"), fullPage: true });
  assert.deepEqual(errors, []); await ctx.close();
});

test("incomplete: blanks aren't $0, unknown types aren't counted, and the total says so", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("blanks"), { width: 390 });
  assert.equal(await text(page, "nw.kick"), "Net worth so far");
  assert.equal(await text(page, "nw.net"), "−$250,000");
  assert.equal(await page.isVisible(".nw-inc"), true);
  assert.equal(await text(page, "nw.inc"), "2 items have no value yet, so they aren’t counted. 1 item has a type this version of the app doesn’t recognise, so it isn’t counted.");
  assert.equal(await text(page, "nw.s1.v"), "—", "no balance shows as a dash");
  assert.equal(await text(page, "nw.e1.v"), "$0", "a known zero stays $0");
  assert.equal(await text(page, "nw.h1.sub"), "Home · add a value");
  assert.equal(await text(page, "nw.x1.sub"), "Not counted: this version of the app doesn’t recognise its type");
  assert.ok((await page.$$eval(".ex-gh h3", els => els.map(e => e.textContent))).includes("Not counted"));
  assert.equal(await text(page, "nw.h1.eq.e"), "—");
  assert.equal(await text(page, "nw.h1.eq.note"), "Add a value to see the equity.");
  assert.equal(await page.isVisible(".nw-est"), false, "no estimate line when nothing estimated is counted");
  // the unknown item keeps everything it had when edited elsewhere (here: just opening and closing)
  await editNetWorth(page, "x1");
  assert.match(await page.textContent("#sheet"), /saved by a newer version of the app/);
  await closeSheet(page); await settle(page);
  assert.deepEqual((await saved(page)).nw.accounts.x1, (B("blanks")).nw.accounts.x1);
  assert.deepEqual(errors, []); await ctx.close();
});

test("add a mortgage, then the home it's for: one save each, the format moves to 5 once, equity appears", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("savingsKiwi"), { width: 390 });
  assert.equal((await saved(page)).version, 4);
  let w = await writes(page);
  await page.click(".add-row[data-nw-new]");
  await page.click('#sheet [data-wa-side="liability"]');
  assert.equal(await page.locator("#sheet .wa-tile").count(), 8);
  await page.click('#sheet [data-wa-cat="mortgage"]');
  assert.equal(await page.inputValue("#waName"), "Mortgage");
  await page.fill("#waName", "Home loan"); await page.fill("#waAmt", "400,000.456");
  assert.match(await page.textContent("#sheet"), /Add the property as an asset to link them/);
  assert.match(await page.textContent("#sheet"), /Your repayments are separate/);
  await page.click("#sheet .wa-add"); await sheetGone(page); await settle(page);
  let b = await saved(page);
  const m = Object.values(b.nw.accounts).find(a => a.name === "Home loan");
  assert.deepEqual([m.type, m.kind, m.balance, m.property], ["Debt", "mortgage", 400000.46, undefined], "rounded to the cent");
  assert.equal(b.version, 5); assert.equal(await writes(page), w + 1);
  w = await writes(page);
  // the home: estimate on by default, dated today, and the mortgage offered for linking
  await page.click(".add-row[data-nw-new]");
  await page.click('#sheet [data-wa-side="asset"]');
  await page.click('#sheet [data-wa-cat="home"]');
  assert.equal(await page.isChecked("#waEst"), true);
  assert.equal(await page.inputValue("#waValued"), await today(page));
  await page.fill("#waName", "Our home"); await page.fill("#waAmt", "650000");
  await page.check(`#sheet input[name="waLink"][value="${m.id}"]`);
  await page.click("#sheet .wa-add"); await sheetGone(page); await settle(page);
  b = await saved(page);
  const h = Object.values(b.nw.accounts).find(a => a.name === "Our home");
  assert.deepEqual([h.type, h.kind, h.balance, h.est, h.valued], ["Property", "home", 650000, true, await today(page)]);
  assert.equal(b.nw.accounts[m.id].property, h.id, "linked in the same save");
  assert.equal(await writes(page), w + 1);
  assert.equal(await text(page, `nw.${h.id}.eq.e`), "$249,999.54", "650,000 − 400,000.46");
  assert.equal(await text(page, "nw.net"), "$278,110.29");
  assert.equal(await text(page, "nw.est"), "Includes $650,000 of estimated values");
  assert.deepEqual(errors, []); await ctx.close();
});

test("the Add form checks amounts before anything is saved", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("everydayOnly"), { width: 390 });
  const w = await writes(page);
  await page.click(".add-row[data-nw-new]");
  await page.click('#sheet [data-wa-side="asset"]'); await page.click('#sheet [data-wa-cat="vehicle"]');
  for (const [v, msg] of [["-5", "Enter 0 or more"], ["abc", "Enter a number"], ["100000001", "That’s more than $100 million. Check the number"]]) {
    await page.fill("#waAmt", v); await page.click("#sheet .wa-add");
    assert.equal(await page.textContent("#waAmtErr"), msg);
    assert.equal(await page.getAttribute("#waAmt", "aria-invalid"), "true");
    assert.equal(await page.evaluate(() => document.activeElement.id), "waAmt");
  }
  await page.click("[data-wa-back]"); await page.click("[data-wa-back]");
  await page.click('#sheet [data-wa-side="liability"]'); await page.click('#sheet [data-wa-cat="card"]');
  await page.fill("#waAmt", "-20"); await page.click("#sheet .wa-add");
  assert.equal(await page.textContent("#waAmtErr"), "Enter what you owe as a positive number");
  // blank is allowed: it's added with no value (not $0) and the total says it's incomplete
  await page.fill("#waAmt", ""); await page.click("#sheet .wa-add"); await sheetGone(page); await settle(page);
  const card = Object.values((await saved(page)).nw.accounts).find(a => a.kind === "card");
  assert.equal(card.balance, null);
  assert.equal(await text(page, "nw.kick"), "Net worth so far");
  assert.equal(await writes(page), w + 1, "the refused tries saved nothing");
  assert.deepEqual(errors, []); await ctx.close();
});

test("edit sheet: estimate, valued date, re-dating on a new value, category, linking and unlinking", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("couple"), { width: 390 });
  await editNetWorth(page, "h1");
  assert.equal(await page.inputValue('#sheet [data-nwx="cat"]'), "home");
  assert.equal(await page.isChecked('#sheet [data-nwx="est"]'), true);
  assert.equal(await page.inputValue('#sheet [data-nwx="valued"]'), "2026-10-15");
  assert.equal(await page.locator("#sheet .nw-linked li").count(), 2);
  await setField(page, '#sheet [data-f="balance"]', "800000");
  await page.waitForFunction(() => document.querySelector('#sheet [data-k="nw.h1.eq.e"]').textContent === "$249,600");
  await settle(page);
  assert.equal((await saved(page)).nw.accounts.h1.valued, await today(page), "a new estimate is dated today");
  await page.click('#sheet [data-nwx-unlink="m2"]'); await settle(page);
  assert.equal((await saved(page)).nw.accounts.m2.property, undefined);
  assert.equal(await page.locator("#sheet .nw-linked li").count(), 1);
  await page.selectOption('#sheet [data-nwx="link"]', "m2"); await settle(page);
  assert.equal((await saved(page)).nw.accounts.m2.property, "h1");
  await closeSheet(page);
  // a mortgage's property link
  await editNetWorth(page, "m1");
  await page.selectOption('#sheet [data-nwx="property"]', ""); await settle(page);
  assert.equal((await saved(page)).nw.accounts.m1.property, undefined);
  await closeSheet(page); await settle(page);
  assert.equal(await text(page, "nw.m1.sub"), "Mortgage");
  // switching an estimate off removes the tag; the category changes type and kind together
  await editNetWorth(page, "c1");
  await page.click('#sheet label.switch-row'); await settle(page);
  assert.equal((await saved(page)).nw.accounts.c1.est, undefined);
  await page.selectOption('#sheet [data-nwx="cat"]', "business"); await settle(page);
  assert.deepEqual([(await saved(page)).nw.accounts.c1.type, (await saved(page)).nw.accounts.c1.kind], ["Asset", "business"]);
  await page.selectOption('#sheet [data-nwx="cat"]', "savings"); await settle(page);
  const c1 = (await saved(page)).nw.accounts.c1;
  assert.deepEqual([c1.type, c1.kind, c1.est], ["Savings", undefined, undefined], "fields that don't apply are tidied");
  await closeSheet(page);
  assert.deepEqual(errors, []); await ctx.close();
});

test("an estimate over a year old gets a quiet 'Update value'; a fresh one doesn't", { skip }, async () => {
  const b = B("homeowner"); b.nw.accounts.h1.valued = "2025-06-01";
  const { page, errors, ctx } = await nwTab(b, { width: 390 });
  assert.equal(await text(page, "nw.h1.flag"), "Update value");
  assert.equal(await text(page, "nw.e1.flag"), "");
  await editNetWorth(page, "h1");
  assert.match(await page.textContent("#sheet"), /This estimate is over a year old/);
  await setField(page, '#sheet [data-f="balance"]', "720000"); await settle(page);
  await closeSheet(page); await settle(page);
  assert.equal(await text(page, "nw.h1.flag"), "", "updating the value clears the reminder");
  assert.deepEqual(errors, []); await ctx.close();
});

test("deleting a property keeps its mortgages (still counted), just unlinked, and says so first", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("couple"));
  await editNetWorth(page, "h1");
  await page.click("#sheet [data-del]");
  assert.match(await page.textContent("#dlgP"), /2 mortgages are linked to it\. They stay, and are still counted in what you owe, but won’t be linked to a property/);
  await page.click("#dlgYes"); await sheetGone(page); await settle(page);
  const b = await saved(page);
  assert.equal(b.nw.accounts.h1, undefined);
  assert.deepEqual([b.nw.accounts.m1.property, b.nw.accounts.m2.property], [undefined, undefined]);
  assert.equal(await text(page, "nw.debt"), "$569,840", "what's owed is unchanged");
  assert.equal(await text(page, "nw.net"), "−$463,949.82");
  assert.deepEqual(errors, []); await ctx.close();
});

test("viewers see equity and estimates but can't add, link, unlink or change categories", { skip }, async () => {
  const init = { households: [{ id: "hh-1", name: "Fran’s budget", role: "viewer", budget: B("couple") }] };
  const { page, errors, ctx } = await open(null, { init });
  await page.waitForFunction(() => document.querySelector("#saveText").textContent === "View only");
  await goTab(page, "networth");
  assert.equal(await page.locator("[data-nw-new]").count(), 0);
  assert.equal(await text(page, "nw.h1.eq.e"), "$229,600");
  await editNetWorth(page, "h1");
  for (const sel of ['[data-nwx="cat"]', '[data-nwx="est"]', '[data-nwx="valued"]']) assert.equal(await page.isDisabled(`#sheet ${sel}`), true, sel);
  assert.equal(await page.locator("#sheet [data-nwx-unlink], #sheet [data-nwx=\"link\"], #sheet [data-del]").count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});

for (const [width, scheme] of [[320, "light"], [390, "dark"], [430, "light"], [768, "dark"], [1280, "light"]]) {
  test(`${width}px ${scheme}: Wealth page and Add flow fit with nothing sideways or cut off`, { skip }, async () => {
    const { page, errors, ctx } = await nwTab(B("investor"), { width });
    await page.emulateMedia({ colorScheme: scheme });
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(await sideways(), false);
    const clipped = await page.$$eval(".ex-amt, .nw-head .amt, .ex-gt, .nw-eq span", els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
    assert.deepEqual(clipped, []);
    await page.click(".add-row[data-nw-new]");
    await page.click('#sheet [data-wa-side="asset"]');
    const fits = () => page.evaluate(() => { const s = document.querySelector("#sheet"); return s.scrollWidth <= s.clientWidth + 1; });
    assert.equal(await fits(), true, "categories fit");
    const small = await page.$$eval("#sheet .wa-tile, #sheet [data-wa-back], #sheet [data-sheet=close]", els => els.filter(e => e.getBoundingClientRect().height < 44).length);
    assert.equal(small, 0, "every tap target is at least 44px tall");
    if (width === 390) await page.screenshot({ path: join(SHOTS, `wealth-add-cats-390-${scheme}.png`) });
    await page.click('#sheet [data-wa-cat="rental"]');
    assert.equal(await fits(), true, "the form fits");
    await page.click('#sheet [data-sheet="close"]'); await sheetGone(page);
    await editNetWorth(page, "r1");
    assert.equal(await fits(), true, "the property sheet fits");
    await closeSheet(page);
    if (width === 390 || width === 1280) await page.screenshot({ path: join(SHOTS, `wealth-investor-${width}-${scheme}.png`), fullPage: true });
    assert.deepEqual(errors, []); await ctx.close();
  });
}

test("setup (D5): debts ask what kind; a mortgage can add the home's estimated value, linked, with equity", { skip }, async () => {
  const { completeSetup } = await import("./helpers.js");
  const CLOCK = new Date(2026, 11, 4, 12);
  // first the debt sheet itself: the pills, the name they fill in, and the home field only for a mortgage
  const r = await open(null, { device: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, clock: CLOCK, init: { households: [] }, waitFor: "#fHousehold", hash: "" });
  const p = r.page;
  // walk to step 4 by hand to check the debt sheet
  await p.check('#fHousehold input[name="obmode"][value="solo"]'); await p.fill('#fHousehold [name="me"]', "Rua"); await p.click('#fHousehold button[type="submit"]');
  await p.waitForSelector('.su[data-stage="2"]');
  await p.fill('[data-su="pay.0"]', "2000"); await p.check('input[name="sufreq0"][value="fortnightly"]'); await p.fill('[data-su="payday.0"]', "2026-11-26");
  await p.click('.su-foot [data-sa="next"]'); await p.waitForSelector('.su[data-stage="3"]');
  await p.check('input[data-su="noBills"]'); await p.click('.su-foot [data-sa="next"]'); await p.waitForSelector('.su[data-stage="4"]');
  await p.click('.su [data-sa="acc-add"][data-id="debts"]'); await p.waitForSelector(".su-sheet");
  assert.deepEqual(await p.$$eval('.su-sheet input[name="shkind"]', L => L.map(i => i.parentElement.textContent.trim())), ["Mortgage", "Student loan", "Credit card", "Car loan", "Other"]);
  assert.equal(await p.locator('.su-sheet [data-sh="home"]').count(), 0);
  await p.check('.su-sheet input[name="shkind"][value="student"]');
  assert.equal(await p.inputValue('.su-sheet [data-sh="name"]'), "Student loan");
  await p.check('.su-sheet input[name="shkind"][value="mortgage"]');
  assert.equal(await p.inputValue('.su-sheet [data-sh="name"]'), "Mortgage", "an untouched name follows the kind");
  assert.equal(await p.locator('.su-sheet [data-sh="home"]').count(), 1);
  await p.fill('.su-sheet [data-sh="home"]', "abc"); await p.fill('.su-sheet [data-sh="balance"]', "380000");
  await p.click('.su-sheet [data-sa="sheet-ok"]');
  assert.match(await p.textContent(".su-sheet"), /Enter your home’s value as a number/);
  await p.fill('.su-sheet [data-sh="home"]', "640,000");
  await p.screenshot({ path: join(SHOTS, "wealth-setup-mortgage-390.png") });
  await p.click('.su-sheet [data-sa="sheet-ok"]'); await p.waitForSelector(".su-sheet", { state: "detached" });
  assert.match(await p.textContent(".su"), /Mortgage · home \$640,000(\.00)? \(est\.\)/);
  assert.deepEqual(r.errors, []); await r.ctx.close();
  // and all the way through: the finished budget has the home, linked and estimated
  const f = await open(null, { device: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, clock: CLOCK, init: { households: [] }, waitFor: "#fHousehold", hash: "" });
  await completeSetup(f.page, { accounts: [["bank", "Everyday", "Operating", 900], ["debts", "Home loan", "Debt", 380000, { kind: "mortgage", home: 640000 }]], to: "home" });
  await settle(f.page);
  const b = await saved(f.page), L = Object.values(b.nw.accounts), m = L.find(a => a.name === "Home loan"), h = L.find(a => a.type === "Property");
  assert.deepEqual([m.kind, m.property, h.kind, h.balance, h.est, h.valued], ["mortgage", h.id, "home", 640000, true, "2026-12-04"]);
  assert.equal(b.version, 5);
  await goTab(f.page, "networth");
  assert.equal(await text(f.page, `nw.${h.id}.eq.e`), "$260,000");
  assert.deepEqual(f.errors, []); await f.ctx.close();
});

test("Progress: Property appears when it applies, a newly added home is explained (not called growth), old snapshots unchanged", { skip }, async () => {
  const S = HOUSEHOLDS.savingsKiwi(), then = toStored(S); // a month ago: format 4, no property
  const now = new Date(), m = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const month = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-01`;
  const snap = { id: 101, month, kind: "monthly", taken_at: `${month}T00:10:00+13:00`, taken_by: null, data: { version: 4, people: then.people, nw: then.nw, goals: then.goals } };
  const today = HOUSEHOLDS.savingsKiwi();
  today.nw.accounts.push({ id: "h1", name: "Our home", type: "Property", kind: "home", balance: 650000, est: true, owner: null, pos: 9 },
    { id: "m1", name: "Home loan", type: "Debt", kind: "mortgage", balance: 400000, property: "h1", owner: null, pos: 10 });
  const init = { noAutoSnapshot: true, households: [{ id: "hh-1", name: "Test household", role: "owner", budget: toStored(today), snapshots: [snap],
    members: [{ user_id: "u-me", display_name: "Rua", email: "r@example.com", role: "owner", joined_at: "2026-01-01" }] }] };
  const { page, errors, ctx } = await open(null, { init, width: 390, storage: { "mb-tours-u-me": JSON.stringify({ tabs: { progress: "done" } }) } });
  await settle(page); await goTab(page, "progress"); await page.waitForSelector(".pg-hero");
  const rows = await page.$$eval(".pg-rows .pg-rl", L => L.map(e => e.childNodes[0].textContent));
  assert.deepEqual(rows, ["Cash", "Investments", "KiwiSaver / super", "Property", "Debt"], "Property shown; Other assets (empty) isn't");
  const notes = await page.textContent("#pgNotes");
  assert.match(notes, /you added Our home \(\$650,000\) and Home loan \(owing \$400,000\)\. That’s part of the change, not growth\./);
  assert.doesNotMatch(notes, /grew|increase in value|went up because/i, "no invented causes");
  assert.match(await page.textContent(".pg-ad"), /Today includes \$650,000 of estimated values/);
  const stored = await fake(page, () => window.__fake.hh("hh-1").snapshots[0].data);
  assert.deepEqual(stored, snap.data, "the snapshot is exactly as it was stored");
  await page.screenshot({ path: join(SHOTS, "wealth-progress-390.png"), fullPage: true });
  assert.deepEqual(errors, []); await ctx.close();
});

test("a new mortgage starts linked only to a property of the matching kind", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("couple"), { width: 390 }); // one property: a home
  const pick = async cat => { await page.click(".add-row[data-nw-new]"); await page.click('#sheet [data-wa-side="liability"]'); await page.click(`#sheet [data-wa-cat="${cat}"]`); const v = await page.inputValue("#waProp"); await page.click('#sheet [data-sheet="close"]'); await page.waitForSelector("#sheet", { state: "hidden" }); return v; };
  assert.equal(await pick("mortgage"), "h1");
  assert.equal(await pick("rentalMortgage"), "", "an investment property mortgage isn't assumed to be on the home");
  assert.deepEqual(errors, []); await ctx.close();
});

test("the suggested name is one nobody else uses (goals find accounts by name)", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("savingsKiwi"), { width: 390 }); // already has "KiwiSaver"
  await page.click(".add-row[data-nw-new]"); await page.click('#sheet [data-wa-side="asset"]'); await page.click('#sheet [data-wa-cat="kiwisaver"]');
  assert.equal(await page.inputValue("#waName"), "KiwiSaver 2");
  assert.deepEqual(errors, []); await ctx.close();
});

test("offline: a home added with no connection is kept on this device and saved (format 5) on reconnecting", { skip }, async () => {
  const { page, errors, ctx } = await nwTab(B("savingsKiwi"), { width: 390 });
  await ctx.setOffline(true);
  await page.click(".add-row[data-nw-new]"); await page.click('#sheet [data-wa-side="asset"]'); await page.click('#sheet [data-wa-cat="home"]');
  await page.fill("#waName", "Our home"); await page.fill("#waAmt", "650000");
  await page.click("#sheet .wa-add"); await sheetGone(page);
  assert.equal(await text(page, "nw.grp.prop"), "$650,000", "shown straight away");
  assert.equal(Object.values((await saved(page)).nw.accounts).some(a => a.type === "Property"), false, "not on the server yet");
  assert.equal((await saved(page)).version, 4);
  await ctx.setOffline(false);
  await page.waitForFunction(() => Object.values(window.__fake.budget.nw.accounts).some(a => a.type === "Property"), null, { timeout: 15000 });
  const b = await saved(page);
  assert.equal(b.version, 5, "the upgrade arrives together with the home");
  assert.deepEqual(errors.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)), []); await ctx.close();
});

test("switching households: each shows its own property, equity and totals, and nothing crosses over", { skip }, async () => {
  const couple = B("couple");
  const init = { households: [
    { id: "hh-1", name: "Fran’s place", role: "owner", budget: couple },
    { id: "hh-2", name: "Eli’s budget", role: "editor", budget: B("investor"), members: [{ user_id: "u-eli", display_name: "Eli", email: "e@example.com", role: "owner", joined_at: "2026-01-01" }, { user_id: "u-me", display_name: "Jarden", email: "j@example.com", role: "editor", joined_at: "2026-01-01" }] },
  ] };
  const { page, errors, ctx } = await open(null, { init, width: 390 });
  await settle(page); await goTab(page, "networth");
  assert.equal(await text(page, "nw.net"), "$316,050.18");
  await page.click("#hhBtn"); await page.click('#hhPop [data-switch="hh-2"]');
  await page.waitForFunction(() => document.querySelector('[data-k="nw.net"]')?.textContent === "$645,400.50");
  assert.equal(await text(page, "nw.r1.eq.e"), "$159,999.50");
  assert.equal(await page.locator('li:has(> [data-edit-nw="h1"]) .nw-eq').count(), 1);
  assert.equal(await text(page, "nw.m4.sub"), "Mortgage", "an unlinked mortgage says so plainly");
  const hh1 = await fake(page, () => window.__fake.hh("hh-1").budget);
  assert.deepEqual(hh1, couple, "the first household is untouched");
  assert.deepEqual(errors, []); await ctx.close();
});

test("exports: the CSV lists category, estimate, valued date and linked property; the backup keeps every field and imports cleanly", { skip }, async () => {
  const { readFile } = await import("node:fs/promises");
  const { page, errors, ctx } = await nwTab(B("couple"), { width: 1280 });
  const grab = async act => { await page.click("#menuBtn"); await page.waitForSelector("#drawer:not([hidden])"); await page.click('#drawer [data-act="data"]');
    const dl = page.waitForEvent("download"); await page.click(`#drawer [data-act="${act}"]`); const d = await dl; return { name: d.suggestedFilename(), body: await readFile(await d.path(), "utf8") }; };
  const csv = await grab("csv");
  assert.match(csv.body, /Account,Type,Category,Owner,Balance,Estimated,Valued,Linked property,Earmarked/);
  assert.match(csv.body, /Our home,Property,Home,Shared,780000,yes,2026-10-15,,/);
  assert.match(csv.body, /Home loan,Debt,Home mortgage,Shared,512400(\.00)?,,,Our home,/);
  assert.match(csv.body, /Net worth,.*316050\.18/);
  assert.match(csv.body, /Includes estimated values,.*794000/);
  const bk = await grab("backup");
  assert.match(bk.name, /_v5_backup/);
  const json = JSON.parse(bk.body);
  assert.equal(json.version, 5);
  const acc = id => json.nw.accounts.find(a => a.id === id); // (a backup is the in-memory budget, as it always was)
  const { pos, ...home } = B("couple").nw.accounts.h1, { pos: _p, ...got } = acc("h1");
  assert.deepEqual(got, home, "every field of the home, exactly");
  assert.equal(acc("m1").property, "h1");
  await ctx.close();
  // restoring it into a household still on format 4: the budget moves to 5 with the property and links
  const o = await nwTab(B("savingsKiwi"), { width: 1280 });
  await o.page.setInputFiles("#importFile", { name: bk.name, mimeType: "application/json", buffer: Buffer.from(bk.body) });
  await o.page.click("#dlgYes"); // the household has data, so "Replace the current budget?" always asks (waits for it to open)
  await o.page.waitForFunction(() => window.__fake.budget.nw.accounts.h1, null, { timeout: 8000 });
  const b = await saved(o.page);
  assert.equal(b.version, 5); assert.equal(b.nw.accounts.m2.property, "h1");
  assert.deepEqual([...errors, ...o.errors], []); await o.ctx.close();
});
