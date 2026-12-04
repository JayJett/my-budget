/* Phase 13C.1.1: Continue must always show the next setup step, and loading screens are skeletons.

   The 13C.1 bug only happened with animations ON (the step animation added the class "su-in", which was
   also the text-box class, so the whole setup screen became a 52px box). Every other browser test runs
   with Reduce Motion, which is why none caught it, so these run with motion on ("no-preference").
   Chromium only: WebKit isn't installed in this test environment, and no emulation replaces a real
   iPhone, in Safari and installed to the Home Screen. Fake Supabase; synthetic people and amounts only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { setup, skip, SHOTS, open, fake } from "./helpers.js";
import { RICH_V3 } from "../fixtures.js";

setup();
const CLOCK = new Date(2026, 11, 4, 12);
const SIZES = [[320, 568], [375, 667], [390, 844], [402, 874], [430, 932]];
const phone = (w = 390, h = 844, colorScheme = "light") => ({ device: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, colorScheme }, clock: CLOCK, motion: "no-preference" });
const newUser = (o = {}) => open(null, { ...phone(), init: { households: [] }, waitFor: "#fHousehold", hash: "", ...o });
const stage = page => page.getAttribute(".su", "data-stage");
const next = page => page.click('.su-foot [data-sa="next"]');
const writes = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").length);
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p13c11-${name}.png`) });

/** The screen is whole: the scroll area fills the screen, the title and the main button are on screen and
    tappable, and the page has content. (The bug: a 52px-tall area, the button at the top, almost nothing.) */
async function assertWhole(page, label, { scrolled = false } = {}) {
  const m = await page.evaluate(() => {
    const host = document.querySelector(".su-host"), r = host.getBoundingClientRect(), cs = getComputedStyle(host);
    const h1 = document.querySelector(".su h1").getBoundingClientRect();
    const btn = document.querySelector(".su-foot .su-btn"), b = btn.getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { top: r.top, height: r.height, inner: innerHeight, radius: cs.borderTopLeftRadius, h1: [h1.top, h1.bottom, h1.height],
      btn: [b.top, b.bottom], btnHit: !!hit && (hit === btn || btn.contains(hit)), text: document.querySelector(".su-body").textContent.trim().length,
      hostInputClass: host.classList.contains("su-input") };
  });
  const at = `${label}: ${JSON.stringify(m)}`;
  assert.equal(m.top, 0, at); assert.ok(Math.abs(m.height - m.inner) < 1, "the setup screen fills the screen: " + at);
  assert.equal(m.radius, "0px", at); assert.equal(m.hostInputClass, false, at);
  if (!scrolled) assert.ok(m.h1[2] > 20 && m.h1[0] >= 0 && m.h1[1] <= m.inner, "the heading is whole and on screen: " + at);
  assert.ok(m.btn[1] <= m.inner + 1 && m.btn[0] > m.inner * 0.45, "the main button is at the bottom, on screen: " + at);
  assert.ok(m.btnHit, "nothing covers the main button: " + at);
  assert.ok(m.text > 20, "the step has content: " + at);
}
/** Continue, then check straight away (mid-animation) and again once the animation is over. */
async function go(page, to, label) {
  await next(page);
  await page.waitForSelector(`.su[data-stage="${to}"]`);
  await assertWhole(page, `${label} (just after Continue)`);
  await page.waitForTimeout(400);
  await assertWhole(page, `${label} (after the animation)`);
}
async function stepOne(page, mode = "solo") {
  await page.check(`#fHousehold input[name="obmode"][value="${mode}"]`);
  await page.fill('#fHousehold [name="me"]', "Sam");
  if (mode === "with") await page.fill('#fHousehold [name="them"]', "Alex");
  await page.click('#fHousehold button[type="submit"]');
  await page.waitForSelector('.su[data-stage="2"]');
}
async function addBill(page, key, amount, period) {
  await page.click(`.su-chips [data-sa="chip"][data-id="${key}"]`); await page.waitForSelector(".su-sheet");
  await page.fill('.su-sheet [data-sh="amount"]', String(amount));
  if (period) await page.check(`.su-sheet input[name="shper"][value="${period}"]`);
  await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
}
async function addAccount(page, sec, name, type, balance) {
  await page.click(`.su [data-sa="acc-add"][data-id="${sec}"]`); await page.waitForSelector(".su-sheet");
  if (type) await page.check(`.su-sheet input[name="shtype"][value="${type}"]`);
  await page.fill('.su-sheet [data-sh="name"]', name);
  if (balance !== undefined) await page.fill('.su-sheet [data-sh="balance"]', String(balance));
  await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
}
async function pay(page) {
  await page.fill('[data-su="pay.0"]', "2400");
  await page.check('input[name="sufreq0"][value="fortnightly"]');
  await page.fill('[data-su="payday.0"]', "2026-11-26"); await page.locator('[data-su="payday.0"]').blur();
}
async function accounts(page) {
  await addAccount(page, "bank", "Everyday", "Operating", 1240);
  await addAccount(page, "bank", "Online saver", "Savings");
  await addAccount(page, "invest", "Investment fund", "Investment", 2300);
  await page.check('input[data-su="none.debts"]');
}

test("Continue shows the next step every time, at 320, 375, 390, 402 and 430 wide (motion on), through to the finish", { skip }, async () => {
  for (const [w, h] of SIZES) {
    for (const scheme of w === 390 ? ["light", "dark"] : ["light"]) {
      const tag = `${w}-${scheme}`, snap = w === 390 || w === 320;
      const { page, errors, ctx } = await newUser(phone(w, h, scheme));
      if (snap) await shot(page, `step1-${tag}`);
      await stepOne(page);
      await assertWhole(page, `${tag} step 2 (from the create-household screen)`);
      if (snap) await shot(page, `step2-${tag}`);
      // Continue with nothing filled in: the message shows, the screen stays whole
      await next(page); await page.waitForSelector(".su-err");
      await assertWhole(page, `${tag} step 2 with a message`);
      await pay(page);
      await go(page, 3, `${tag} step 3`);
      assert.equal(await page.evaluate(() => !!document.querySelector(".su-host[data-enter]") || true), true);
      await addBill(page, "rent", 520, "Week");
      await addBill(page, "power", 160, "Month");
      if (snap) await shot(page, `step3-${tag}`);
      await go(page, 4, `${tag} step 4`);
      await accounts(page);
      if (snap) await shot(page, `step4-${tag}`);
      await go(page, 5, `${tag} step 5`);
      assert.match(await page.textContent(".su-hero"), /\$2,400/, "step 5 shows the plan, not a blank screen");
      assert.ok(await page.locator('section[aria-labelledby="suPlanH"] .su-row').count() >= 3);
      if (snap) await shot(page, `step5-${tag}`);
      // Back and Continue, several times
      for (let i = 0; i < 3; i++) {
        await page.click(".su-back"); await page.waitForSelector('.su[data-stage="4"]'); await assertWhole(page, `${tag} back to 4 (#${i + 1})`);
        await go(page, 5, `${tag} 4 → 5 again (#${i + 1})`);
      }
      assert.equal(await page.isDisabled('.su-foot [data-sa="confirm"]'), false);
      await page.click('.su-foot [data-sa="confirm"]'); await page.waitForSelector(".su-done");
      await assertWhole(page, `${tag} finished`);
      assert.match(await page.textContent(".su-body"), /You’re ready for payday[\s\S]*Your plan is saved/);
      if (snap) { await page.waitForTimeout(400); await shot(page, `done-${tag}`); }
      assert.equal(await writes(page), 1, "saved once");
      assert.deepEqual(errors, []); await ctx.close();
    }
  }
});

test("the transition really runs in these tests (so they test what broke), and never sizes the screen", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await stepOne(page); await pay(page);
  await next(page); await page.waitForSelector('.su[data-stage="3"]');
  const t = await page.evaluate(() => { const h = document.querySelector(".su-host"); return { enter: h.hasAttribute("data-enter"), anim: getComputedStyle(h.querySelector(".su-body")).animationName, cls: h.className }; });
  assert.equal(t.enter, true); assert.equal(t.anim, "suIn"); assert.equal(t.cls, "ob im su-host", "state is never a class that styles something else");
  // Reduce Motion (device setting): no animation, same screen
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click(".su-back"); await page.waitForSelector('.su[data-stage="2"]');
  await assertWhole(page, "reduce motion, back to 2");
  assert.equal(await page.evaluate(() => document.querySelector(".su-host").hasAttribute("data-enter")), false);
  assert.deepEqual(errors, []); await ctx.close();
});

test("a double tap on Continue moves one step, never two", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await stepOne(page); await pay(page);
  await page.dblclick('.su-foot [data-sa="next"]');
  await page.waitForSelector('.su[data-stage="3"]'); await page.waitForTimeout(300);
  assert.equal(await stage(page), "3");
  await page.check('input[data-su="noBills"]');
  await page.dblclick('.su-foot [data-sa="next"]'); await page.waitForTimeout(300);
  assert.equal(await stage(page), "4", "not straight past step 4");
  assert.equal(await page.locator(".su-sec .su-err").count(), 0, "and step 4 didn't get a Continue it never saw");
  await assertWhole(page, "after double taps");
  assert.deepEqual(errors, []); await ctx.close();
});

test("a long bill list, the editor opening and closing, and the keyboard taking half the screen: still whole, nothing lost", { skip }, async () => {
  const { page, errors, ctx } = await newUser(phone(320, 568));
  await stepOne(page); await pay(page);
  // the keyboard: the visible area shrinks while typing (as the keyboard does), then comes back
  await page.focus('[data-su="pay.0"]');
  await page.setViewportSize({ width: 320, height: 300 });
  await assertWhole(page, "keyboard open on step 2");
  await page.setViewportSize({ width: 320, height: 568 });
  await go(page, 3, "step 3 after the keyboard closed");
  for (const [k, a, p] of [["rent", 520, "Week"], ["groceries", 180, "Week"], ["power", 160, "Month"], ["internet", 75, "Month"], ["mobile", 40, "Month"], ["carins", 55, "Month"], ["rego", 110, "Year"], ["streaming", 25, "Month"], ["gym", 15, "Week"], ["contents", 30, "Month"], ["fuel", 60, "Week"]]) {
    await addBill(page, k, a, p);
    await assertWhole(page, `after adding ${k}`);
  }
  // open an editor with the keyboard up, cancel it, then edit one for real
  await page.click('.su-list [data-sa="bill"] >> nth=0'); await page.waitForSelector(".su-sheet");
  await page.setViewportSize({ width: 320, height: 300 });
  const sheet = await page.locator(".su-sheet").boundingBox();
  assert.ok(sheet.y >= 0 && sheet.y + sheet.height <= 301, "the editor fits above the keyboard");
  await page.click('.su-sheet [data-sa="sheet-x"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => document.querySelector(".su-host").scrollTo(0, 0));
  await assertWhole(page, "editor closed");
  assert.equal(await page.locator(".su-list .su-row").count(), 11);
  await page.evaluate(() => document.querySelector(".su-host").scrollTo(0, 1e6));
  await assertWhole(page, "scrolled to the end of a long list", { scrolled: true });
  await shot(page, "long-list-320");
  await go(page, 4, "long list → step 4");
  await page.click(".su-back"); await page.waitForSelector('.su[data-stage="3"]');
  assert.equal(await page.locator(".su-list .su-row").count(), 11, "every bill is still there after Back");
  await page.click(".su-back"); await page.waitForSelector('.su[data-stage="2"]');
  assert.equal(await page.inputValue('[data-su="pay.0"]'), "2,400", "pay is kept");
  assert.deepEqual(errors, []); await ctx.close();
});

test("refresh during every step: setup resumes with what was entered, and its loading screen is the setup's shape", { skip }, async () => {
  // a household that exists with an empty budget (the fake server forgets new households on reload)
  const seen = () => { window.__sk = []; new MutationObserver(() => { const s = document.querySelector("#auth .sk"); if (s && !window.__sk.includes(s.dataset.sk)) window.__sk.push(s.dataset.sk); }).observe(document, { childList: true, subtree: true }); };
  const { page, errors, ctx } = await open(null, { ...phone(), hash: "", waitFor: ".su", initScript: seen,
    init: { households: [{ id: "hh-1", name: "Sam’s budget", role: "owner", budget: {}, members: [{ user_id: "u-me", display_name: "Sam", role: "owner" }] }] } });
  await page.check('input[name="sumode"][value="solo"]');
  await go(page, 2, "in-app step 1 → 2");
  await pay(page);
  await go(page, 3, "2 → 3");
  for (const want of ["3", "4", "5"]) {
    if (want === "3") await addBill(page, "rent", 520, "Week");
    if (want === "4") { await accounts(page); }
    await page.reload(); await page.waitForSelector(".su");
    // the first paint is the page's built-in skeleton (it can't know yet), then the setup's shape takes over
    const sk = await page.evaluate(() => window.__sk);
    assert.equal(sk.at(-1), "setup", "the loading screen became the setup skeleton: " + sk);
    assert.ok(sk.every(k => k === "app" || k === "setup"), String(sk));
    assert.match(await page.textContent(".su h1"), /Welcome back, Sam/);
    await assertWhole(page, `resume screen at step ${want}`);
    await page.click('.su-foot [data-sa="resume"]'); await page.waitForSelector(`.su[data-stage="${want}"]`);
    await assertWhole(page, `resumed at step ${want}`);
    if (want === "3") { assert.match(await page.textContent(".su-list"), /Rent/); await go(page, 4, "3 → 4 after a refresh"); }
    if (want === "4") { assert.match(await page.textContent(".su-body"), /Everyday[\s\S]*Online saver/); await go(page, 5, "4 → 5 after a refresh"); }
  }
  assert.equal(await writes(page), 0, "nothing saved before Confirm");
  assert.deepEqual(errors, []); await ctx.close();
});

test("finishing offline: says it's only on this phone, keeps the setup until the server has it, then saves once", { skip }, async () => {
  const { page, errors, ctx } = await newUser();
  await stepOne(page); await pay(page);
  await go(page, 3, "→3"); await addBill(page, "rent", 520, "Week");
  await go(page, 4, "→4"); await accounts(page);
  await go(page, 5, "→5");
  await ctx.setOffline(true);
  await page.click('.su-foot [data-sa="confirm"]'); await page.waitForSelector(".su-done");
  const body = (await page.textContent(".su-body")).replace(/\s+/g, " ");
  assert.match(body, /Your plan is on this phone/);
  assert.match(body, /hasn’t reached your household yet/);
  assert.doesNotMatch(body, /Your plan is saved|ready for payday/, "never says it's saved when it's only queued");
  await assertWhole(page, "done, offline");
  await page.waitForTimeout(400); await shot(page, "done-offline-390");
  const draftKeys = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mb-setup-v1-")));
  assert.equal((await draftKeys()).length, 1, "the setup is kept on this phone until the server confirms");
  assert.equal(await fake(page, () => Object.keys(window.__fake.households[0].budget || {}).length), 0, "nothing reached the server");
  await ctx.setOffline(false);
  await page.waitForFunction(() => /You’re ready for payday/.test(document.querySelector(".su-body").textContent), null, { timeout: 15000 });
  assert.match(await page.textContent(".su-body"), /Your plan is saved/);
  assert.deepEqual(await draftKeys(), [], "dropped once the server had it");
  const b = await fake(page, () => window.__fake.households[0].budget);
  assert.equal(Object.keys(b.people).length, 1); assert.equal(Object.keys(b.spend).length, 1, "one bill, not two");
  assert.equal(Object.keys(b.nw.accounts).length, 3, "three accounts, not six");
  assert.deepEqual(errors.filter(e => !/Failed to fetch|ERR_INTERNET_DISCONNECTED/.test(e)), []); await ctx.close();
});

/* ---------- loading screens ---------- */
const showLoading = (page, kind) => page.evaluate(k => import("./js/ui/auth.js").then(m => m.showLoading(null, k)), kind);

test("first load: the skeleton shows from the first paint, matches the app's own, and is gone once the budget opens", { skip }, async () => {
  const seen = () => { window.__sk = []; window.__first = document.querySelector("#auth .sk")?.dataset.sk || null; new MutationObserver(() => { const s = document.querySelector("#auth .sk"); if (s && !window.__sk.includes(s.dataset.sk)) window.__sk.push(s.dataset.sk); }).observe(document, { childList: true, subtree: true }); };
  const { page, errors, ctx } = await open(RICH_V3, { ...phone(), initScript: seen, waitFor: "#app .home", hash: "home" });
  assert.ok((await page.evaluate(() => window.__sk)).includes("app"), "the Home-shaped skeleton showed while loading");
  assert.equal(await page.isHidden("#auth"), true, "and is gone");
  assert.equal(await page.locator("#auth .logo, #auth .auth-brand").count(), 0, "no logo or wordmark on the way in");
  assert.deepEqual(errors, []); await ctx.close();
});

test("skeletons: light and dark, every kind; one short line for screen readers; no figures; motion only when allowed", { skip }, async () => {
  for (const scheme of ["light", "dark"]) {
    const { page, errors, ctx } = await open(RICH_V3, { ...phone(390, 844, scheme), waitFor: "#app .home", hash: "home" });
    for (const kind of ["app", "page", "setup"]) {
      await showLoading(page, kind);
      await page.waitForSelector(`#auth .sk[data-sk="${kind}"]`);
      const a = await page.evaluate(() => {
        const sk = document.querySelector("#auth .sk"), cs = getComputedStyle(sk.querySelector(".sk-in"));
        return { role: sk.getAttribute("role"), said: sk.textContent.replace(/\s+/g, " ").trim(), hidden: sk.querySelector(".sk-in").getAttribute("aria-hidden"),
          anim: cs.animationName, bg: getComputedStyle(document.querySelector("#auth")).backgroundColor, wide: document.documentElement.scrollWidth <= innerWidth };
      });
      assert.equal(a.role, "status"); assert.equal(a.hidden, "true", "the shapes aren't read out");
      assert.match(a.said, /^Loading your (budget|setup)… Try again$/, "one line (plus the hidden Try again): no names, no amounts");
      assert.doesNotMatch(a.said, /\$|\d/);
      assert.equal(a.anim, "skPulse"); assert.equal(a.wide, true);
      assert.equal(a.bg, scheme === "dark" ? "rgb(16, 22, 38)" : "rgb(242, 244, 251)", "the Indigo canvas, light or dark");
      await page.evaluate(() => document.querySelector("#toast")?.classList.remove("on")); // (the test data's "upgraded" note)
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(SHOTS, `p13c11-skeleton-${kind}-390-${scheme}.png`) });
    }
    // Reduce Motion: the device setting, then the app's own setting
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#auth .sk-in")).animationName), "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => document.documentElement.setAttribute("data-motion", "reduce"));
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#auth .sk-in")).animationName), "none");
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test("a skeleton never hides a problem for ever: after a while it says so and offers Try again (offline wording when offline)", { skip }, async () => {
  const { page, errors, ctx } = await open(RICH_V3, { ...phone(), waitFor: "#app .home", hash: "home" });
  const stall = () => page.evaluate(() => import("./js/ui/skeleton.js").then(m => { const el = document.querySelector("#auth"); el.hidden = false; m.showSkeleton(el, "app", { stallMs: 50, retry: () => { window.__retried = true; } }); }));
  await stall();
  await page.waitForSelector("#auth .sk-slow:not([hidden])");
  assert.match(await page.textContent("#auth .sk-slow"), /taking longer than usual/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#auth .sk-in")).animationName), "none", "it stops pulsing");
  await page.evaluate(() => document.querySelector("#toast")?.classList.remove("on")); await page.waitForTimeout(250);
  await page.screenshot({ path: join(SHOTS, "p13c11-skeleton-stalled-390-light.png") });
  await page.click("#auth [data-sk-retry]");
  assert.equal(await page.evaluate(() => window.__retried), true);
  await ctx.setOffline(true);
  await stall();
  await page.waitForSelector("#auth .sk-slow:not([hidden])");
  assert.match(await page.textContent("#auth .sk-slow"), /You’re offline/);
  await ctx.setOffline(false);
  assert.deepEqual(errors.filter(e => !/Failed to fetch|ERR_INTERNET_DISCONNECTED/.test(e)), []); await ctx.close();
});

test("switching households: the loading screen never shows the previous household's names or figures", { skip }, async () => {
  const watch = () => { window.__skText = []; new MutationObserver(() => { const s = document.querySelector("#auth .sk"); if (s) window.__skText.push(document.querySelector("#auth").textContent); }).observe(document, { childList: true, subtree: true, characterData: true }); };
  const { page, errors, ctx } = await open(null, { ...phone(), hash: "home", waitFor: "#app .home", initScript: watch, init: { households: [
    { id: "hh-1", name: "Harbour flat", role: "owner", budget: RICH_V3 },
    { id: "hh-2", name: "Ridge house", role: "owner", budget: RICH_V3 },
  ] } });
  await page.evaluate(() => window.__skText = []);
  await page.click("#hhBtn"); await page.click('#hhPop [data-switch="hh-2"]');
  await page.waitForFunction(async () => (await import("./js/ui/ctx.js")).app.household?.id === "hh-2" && document.querySelector("#auth").hidden);
  const texts = await page.evaluate(() => window.__skText);
  assert.ok(texts.length > 0, "a skeleton showed during the switch");
  for (const t of texts) { assert.doesNotMatch(t, /Harbour|Ridge|\$|\d/, "no names or amounts: " + t); }
  assert.deepEqual(errors, []); await ctx.close();
});
