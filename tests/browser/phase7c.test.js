/* Phase 7C: the household screen fits the phone screen, the menu is a proper bottom sheet, and every tab has its own
   optional guided tour. Uses the fake Supabase: no real accounts, households or data. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, fake, goTab, completeSetup } from "./helpers.js";

setup();
const RICH = toStored(migrate(RICH_V3));
const PHONE = { device: { viewport: { width: 390, height: 664 } } };       // iPhone Safari, toolbars showing
const SMALL = { device: { viewport: { width: 320, height: 568 } } };
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p7c-${name}.png`) });
/** Setup and sign-in are a full-screen layer that scrolls by itself (Phase 7C redesign); the page behind never scrolls. */
const fits = page => page.evaluate(() => {
  const s = document.querySelector("#auth:not([hidden]), .ob.im, .su-host"), d = document.documentElement;
  return { h: s.scrollHeight, vh: s.clientHeight, w: Math.max(s.scrollWidth, d.scrollWidth), vw: innerWidth, page: d.scrollHeight <= innerHeight };
});
/** Everyone in the older tests has "seen" every tour; these tests start with none seen. */
const fresh = { "mb-tours-u-me": JSON.stringify({ tabs: {} }) };
const writes = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").length);
const local = page => page.evaluate(() => JSON.parse(localStorage.getItem("mb-tours-u-me") || "{}"));
const remote = page => fake(page, () => window.__fake.authCalls.filter(c => c.name === "updateUser" && c.data && c.data.tours).map(c => c.data.tours));
const invite = page => page.waitForSelector(".tinv", { timeout: 4000 });

/* Setup fitting the screen (steps 2–5) is checked by phase13c1.test.js ("screens at 320, 390, 768 and 1440"). */
test("sign-in: the tagline wraps instead of being cut off", { skip }, async () => {
  const { page, ctx } = await open(null, { init: { signedOut: true }, waitFor: "#fSignin", ...SMALL });
  const t = await page.$eval(".auth-brand small", el => ({ vis: getComputedStyle(el).display !== "none", cut: el.scrollWidth > el.clientWidth + 1 }));
  assert.deepEqual(t, { vis: true, cut: false });
  await shot(page, "signin-320");
  await ctx.close();
});

/* ---------------- the menu as a bottom sheet ---------------- */
/* (the 7C menu-sheet tests moved to phase7d2.test.js: the menu is a drawer now) */

/* ---------------- tours ---------------- */
test("first visits: each tab offers its own tour once; 'Not now' sticks; your progress is saved to your login", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...PHONE }); // nothing stored yet, and a reload keeps what this device saved
  await invite(page);
  assert.match(await page.textContent(".tinv"), /New to Budget\?/);
  await shot(page, "invite-budget");
  await page.click('[data-tinv="no"]');
  await page.waitForSelector(".tinv", { state: "detached" });
  assert.equal((await local(page)).tabs.budget, "dismissed");
  // Net worth asks for itself
  await goTab(page, "networth");
  await invite(page);
  assert.match(await page.textContent(".tinv"), /New to Accounts\?.*what you own and owe/);
  await page.click('[data-tinv="no"]');
  // back to Budget and Net worth: not asked again
  await goTab(page, "budget"); await page.waitForTimeout(1600);
  await goTab(page, "networth"); await page.waitForTimeout(1600);
  assert.equal(await page.locator(".tinv").count(), 0, "no repeat invitations");
  // Goals asks, separately
  await goTab(page, "goals");
  await invite(page);
  assert.match(await page.textContent(".tinv"), /New to Goals\?/);
  // saved to the login (user_metadata), for this person only
  await page.waitForTimeout(1000);
  const sent = await remote(page);
  assert.ok(sent.length >= 1, "sent to your login");
  assert.equal(sent[sent.length - 1].budget, "dismissed");
  assert.equal(sent[sent.length - 1].networth, "dismissed");
  // a refresh remembers
  await page.reload(); await page.waitForSelector("#app .viewas, #app .gl-page");
  await page.waitForTimeout(1600);
  assert.equal(await page.locator(".tinv").count(), 0, "Goals was offered already, so it isn't asked again either");
  assert.deepEqual(errors, []); await ctx.close();
});

test("a tour: spotlight steps for the tab, then done; nothing in the budget changes", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...PHONE, storage: fresh });
  await goTab(page, "networth");
  await invite(page);
  const before = await writes(page);
  await page.click('[data-tinv="go"]');
  await page.waitForSelector(".tour:not([hidden])");
  assert.match(await page.textContent(".tour-n"), /Accounts · 1 of 3/);
  assert.equal(await page.textContent("#tourT"), "Your net worth");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.tour), "next", "focus on Next");
  await shot(page, "tour-networth-1");
  // the spotlight sits on the target and the card doesn't cover it
  const geo = await page.evaluate(() => { const s = document.querySelector(".tour-spot").getBoundingClientRect(), c = document.querySelector(".tour-card").getBoundingClientRect(); return { overlap: !(c.bottom <= s.top || c.top >= s.bottom) && s.height < innerHeight * 0.5, sh: s.height }; });
  assert.ok(geo.sh > 20 && !geo.overlap, "a real spotlight, not covered by the card");
  await page.click('[data-tour="next"]'); assert.equal(await page.textContent("#tourT"), "Your accounts");
  await page.click('[data-tour="next"]'); assert.equal(await page.textContent("#tourT"), "Keeping it current");
  await shot(page, "tour-networth-3");
  await page.click('[data-tour="next"]');
  await page.waitForSelector(".tour", { state: "hidden" });
  assert.equal((await local(page)).tabs.networth, "done");
  assert.equal(await writes(page), before, "the tour saved nothing to the budget");
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("scroll-locked")), false);
  assert.deepEqual(errors, []); await ctx.close();
});

test("tours on empty tabs make sense, skip what isn't there, and replay from the menu", { skip }, async () => {
  const { page, errors, ctx } = await open({}, { ...PHONE, storage: fresh, waitFor: ".su" });
  await completeSetup(page, { to: "budget" }); // no accounts, no goals
  // replay Net worth from the menu while on Budget
  await page.click("#menuBtn"); await page.click('#drawer [data-act="tours"]');
  assert.equal(await page.locator("#drawer [data-tour-replay]").count(), 6, "all six tabs");
  await shot(page, "menu-tours");
  await page.click('#drawer [data-tour-replay="networth"]');
  await page.waitForSelector(".tour:not([hidden])");
  assert.equal(await page.getAttribute('[data-tab="networth"]', "aria-selected"), "true", "went to Net worth first");
  assert.match(await page.textContent(".tour-n"), /1 of 2/, "no review card without accounts, so that stop is skipped");
  await page.click('[data-tour="next"]');
  assert.equal(await page.textContent("#tourT"), "Start with an account");
  await page.click('[data-tour="end"]');
  // Goals with no goals: the first-goal card, and the tour points at it
  await goTab(page, "goals");
  assert.match(await page.textContent(".gl-first"), /No goals yet/);
  await page.click("#menuBtn"); await page.click('#drawer [data-act="tours"]'); await page.click('#drawer [data-tour-replay="goals"]');
  await page.waitForSelector(".tour:not([hidden])");
  let titles = [await page.textContent("#tourT")];
  while (await page.textContent('[data-tour="next"]') === "Next") { await page.click('[data-tour="next"]'); titles.push(await page.textContent("#tourT")); }
  assert.ok(titles.includes("Your goals") && !titles.includes("Personal goals"), titles.join(", "));
  assert.match(await page.textContent("#tourP"), /./);
  await page.click('[data-tour="next"]');
  // Progress before any snapshot
  await goTab(page, "progress");
  await page.waitForSelector(".pg-start");
  await page.click("#menuBtn"); await page.click('#drawer [data-act="tours"]'); await page.click('#drawer [data-tour-replay="progress"]');
  await page.waitForSelector(".tour:not([hidden])");
  assert.equal(await page.textContent("#tourT"), "Your journey starts here");
  assert.doesNotMatch(await page.textContent(".tour-card"), /\$/, "no made-up figures");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".tour", { state: "hidden" });
  assert.deepEqual(errors, []); await ctx.close();
});

test("changing tab mid-tour leaves nothing behind; the old Budget tour counts; another person's progress doesn't", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...PHONE, storage: { "mb-tour-done-u-me": "1", "mb-tours-u-other": JSON.stringify({ tabs: { networth: "done", spending: "done" } }) } });
  await page.waitForTimeout(1800);
  assert.equal(await page.locator(".tinv").count(), 0, "finished the old Budget tour: not asked again");
  await goTab(page, "networth");
  await invite(page); // someone else's "done" on this device doesn't count for you
  await page.click('[data-tinv="go"]');
  await page.waitForSelector(".tour:not([hidden])");
  await page.evaluate(() => { location.hash = "goals"; }); // e.g. the back button
  await page.waitForSelector('[data-tab="goals"][aria-selected="true"]');
  await page.waitForSelector(".tour", { state: "hidden" });
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("scroll-locked")), false, "not left locked");
  assert.deepEqual(errors, []); await ctx.close();
});

test("progress saved on your login counts on this device too, and invitations wait while you're busy", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH, { ...PHONE, storage: fresh, init: { budget: RICH, meta: { tours: { budget: "done", spending: "dismissed" } } } });
  await page.waitForTimeout(1800);
  assert.equal(await page.locator(".tinv").count(), 0, "Budget done on another device");
  await goTab(page, "spending"); await page.waitForTimeout(1800);
  assert.equal(await page.locator(".tinv").count(), 0, "Spending said 'Not now' on another device");
  // open the menu before Invest's invitation would appear: it waits until the menu closes
  await goTab(page, "invest");
  await page.click("#menuBtn"); await page.waitForSelector("#drawer:not([hidden])");
  await page.waitForTimeout(1800);
  assert.equal(await page.locator(".tinv").count(), 0, "not while the menu is open");
  await page.keyboard.press("Escape");
  await invite(page);
  assert.match(await page.textContent(".tinv"), /New to Investments\?/);
  assert.deepEqual(errors, []); await ctx.close();
});

/* Phase 13C.1: the end of setup offers the Payday Playbook or Home (no tour there); each tab still offers
   its own tour on a first visit (above). */

/* ---------------- Phase 7C redesign: the dark welcome and setup ---------------- */
test("welcome: three swipeable slides, buttons always there, shown once per device; sign-in has a way back", { skip }, async () => {
  const { page, errors, ctx } = await open(null, { init: { signedOut: true }, waitFor: ".wl", welcome: true, ...PHONE });
  assert.equal(await page.locator(".wl-slide").count(), 3);
  assert.equal(await page.isVisible('.wl-acts [data-auth="signup"]'), true);
  assert.equal(await page.isVisible('.wl-acts [data-auth="signin"]'), true);
  let f = await fits(page); assert.ok(f.h <= f.vh && f.page, `the welcome fits (${f.h} ≤ ${f.vh})`);
  assert.equal(await page.getAttribute('meta[name="theme-color"]', "content"), "#F2F4FB", "Safari's toolbar matches Indigo light");
  await shot(page, "welcome-1");
  // swipe (scroll the track) and the dots follow; the dots also move the slides
  await page.$eval("#wlTrack", el => el.scrollTo({ left: el.clientWidth * 2 }));
  await page.waitForFunction(() => document.querySelector('[data-wl="2"]').getAttribute("aria-current") === "true");
  await page.click('[data-wl="1"]');
  await page.waitForFunction(() => document.querySelector('[data-wl="1"]').getAttribute("aria-current") === "true");
  await shot(page, "welcome-2");
  // keyboard
  await page.focus("#wlTrack"); await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(() => document.querySelector('[data-wl="0"]').getAttribute("aria-current") === "true");
  // Sign in → the form, with a back arrow; the welcome isn't shown again on this device
  await page.click('.wl-acts [data-auth="signin"]');
  await page.waitForSelector("#fSignin");
  f = await fits(page); assert.ok(f.h <= f.vh, "the sign-in form fits");
  await shot(page, "signin-dark");
  await page.click(".im-back"); await page.waitForSelector(".wl");
  await page.click('.wl-acts [data-auth="signup"]'); await page.waitForSelector("#fSignup");
  assert.equal(await page.evaluate(() => localStorage.getItem("mb-welcome-seen")), "1");
  await page.reload(); await page.waitForSelector("#fSignin");
  assert.equal(await page.locator(".wl").count(), 0, "straight to sign-in next time");
  assert.deepEqual(errors, []); await ctx.close();
});

test("step 1: whatever's picked, Continue (or 'Check again' when joining) stays on screen; nothing sideways", { skip }, async () => {
  // Phase 13C.1: the names are asked on this screen now, so it can grow and scroll; the button stays put
  for (const size of [PHONE, SMALL]) {
    const { page, errors, ctx } = await open(null, { init: { households: [] }, waitFor: "#fHousehold", ...size });
    const vh = size.device.viewport.height;
    for (const v of ["solo", "with", "join", "solo"]) {
      await page.check(`input[name="obmode"][value="${v}"]`);
      const f = await fits(page);
      assert.ok(f.w <= f.vw, `${v}: nothing sideways`);
      assert.equal(f.page, true, "the page behind never scrolls");
      const btn = v === "join" ? ".ob-join-act" : '#fHousehold button[type="submit"]';
      assert.equal(await page.isVisible(btn), true, `${v}: the right button`);
      const r = await page.$eval(btn, e => e.getBoundingClientRect());
      assert.ok(r.bottom <= vh + 1 && r.top >= 0, `${v}: its button is on screen (${Math.round(r.top)}–${Math.round(r.bottom)} of ${vh})`);
    }
    if (size === PHONE) await shot(page, "step1");
    assert.deepEqual(errors, []); await ctx.close();
  }
});
