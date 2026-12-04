/* Phase 13C.1.2: the welcome, sign-in and create-account screens (and the other signed-out screens).
   The sign-in itself is unchanged (same forms, same Supabase calls, same messages); these check the new
   screens on top of it: what's there and what isn't, the journeys through them, Back, the keyboard,
   light/dark, sizes and motion. Fake Supabase; Chromium only (no emulation replaces a real iPhone). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { setup, skip, SHOTS, open, fake, settle } from "./helpers.js";
import { RICH_V3 } from "../fixtures.js";

setup();
const dev = (w = 390, h = 844, colorScheme = "light") => ({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700, colorScheme });
const out = ({ init = {}, waitFor = "#fSignin", w, h, scheme, ...o } = {}) =>
  open(null, { init: { signedOut: true, households: [], ...init }, waitFor, hash: "", device: dev(w, h, scheme), ...o });
const calls = (page, name) => page.evaluate(n => window.__fake.authCalls.filter(c => c.name === n), name);
const msg = page => page.textContent("#authMsg");
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `p13c12-${name}.png`) });

test("first open: welcome → Get started → create account → check email → the link → setup step 1 → step 2", { skip }, async () => {
  const { page, errors, ctx } = await out({ waitFor: '.au[data-au="welcome"]', welcome: true });
  const welcome = (await page.textContent("#auth")).replace(/\s+/g, " ");
  assert.equal((welcome.match(/Moni Money/g) || []).length, 1, "the name once, in the sentence");
  assert.equal(await page.locator("#auth .logo, #auth .auth-brand, #auth .ob-brand, #auth .hart, #auth .wl-dots").count(), 0);
  assert.equal(await page.locator("#auth h1").count(), 1);
  await page.click('.au-acts [data-auth="signup"]');
  await page.waitForSelector("#fSignup");
  assert.equal(await page.textContent("#auth h1"), "Create your account");
  assert.equal(await page.locator("#auth .auth-tabs").count(), 0, "no Sign in / Create account tabs");
  assert.equal(await page.evaluate(() => document.activeElement.name), "name", "straight to the first box");
  await page.fill("#fSignup [name=name]", "Sam"); await page.fill("#fSignup [name=email]", "sam@example.com"); await page.fill("#fSignup [name=password]", "longenough1");
  await page.click('#fSignup button[type="submit"]');
  await page.waitForSelector("#vWait");
  assert.match(await page.textContent("#auth .au"), /sam@example\.com[\s\S]*confirm your email/, "the email step is explained only now, when it applies");
  assert.equal((await calls(page, "signUp")).length, 1);
  // the link in the email signs them in: straight into setup step 1, then step 2
  await fake(page, () => window.__fake.authAs("u-me"));
  await page.waitForSelector("#fHousehold");
  assert.equal(await page.textContent("#fHousehold h1"), "Who is this budget for?");
  await page.check('#fHousehold input[name="obmode"][value="solo"]');
  await page.fill('#fHousehold [name="me"]', "Sam");
  await page.click('#fHousehold button[type="submit"]');
  await page.waitForSelector('.su[data-stage="2"]');
  assert.deepEqual(errors, []); await ctx.close();
});

test("Welcome → Sign in: a wrong password says so in place (kept email, an alert), the right one opens the budget", { skip }, async () => {
  const { page, errors, ctx } = await out({ init: { budget: RICH_V3, households: undefined }, waitFor: '.au[data-au="welcome"]', welcome: true });
  await page.click('.au-acts [data-auth="signin"]'); await page.waitForSelector("#fSignin");
  assert.equal(await page.textContent("#auth h1"), "Welcome back");
  assert.equal(await page.locator('#auth [data-auth="signup"]').count(), 1, "one quiet way to create an account");
  await page.fill("#fSignin [name=email]", "jarden@example.com"); await page.fill("#fSignin [name=password]", "wrong-password");
  await page.click('#fSignin button[type="submit"]');
  await page.waitForFunction(() => /don’t match/.test(document.querySelector("#authMsg").textContent));
  assert.equal(await page.getAttribute("#authMsg", "role"), "alert");
  assert.equal(await page.inputValue("#fSignin [name=email]"), "jarden@example.com", "nothing to type again but the password");
  await shot(page, "signin-error-390-light");
  await page.fill("#fSignin [name=password]", "secret123");
  await page.click('#fSignin button[type="submit"]');
  await page.waitForSelector("#app .viewas, #app .home");
  assert.equal(await page.isHidden("#auth"), true);
  assert.deepEqual(errors, []); await ctx.close();
});

test("an email that isn't one, or empty boxes: the form's own check stops it and nothing is sent", { skip }, async () => {
  const { page, errors, ctx } = await out();
  await page.click('#fSignin button[type="submit"]');
  await page.fill("#fSignin [name=email]", "not-an-email"); await page.fill("#fSignin [name=password]", "x");
  await page.click('#fSignin button[type="submit"]');
  assert.equal(await page.evaluate(() => document.querySelector("#fSignin [name=email]").validity.valid), false);
  assert.equal((await calls(page, "signIn")).length, 0);
  assert.deepEqual(errors, []); await ctx.close();
});

test("password: show and hide keeps the value and the place; boxes are labelled and fit password managers and autofill", { skip }, async () => {
  const { page, errors, ctx } = await out();
  await page.fill("#fSignin [name=password]", "secret123");
  await page.click("#fSignin [data-pw]");
  assert.equal(await page.getAttribute("#fSignin [name=password]", "type"), "text");
  assert.equal(await page.getAttribute("#fSignin [data-pw]", "aria-pressed"), "true");
  assert.equal(await page.getAttribute("#fSignin [data-pw]", "aria-label"), "Hide password");
  assert.equal(await page.inputValue("#fSignin [name=password]"), "secret123");
  await page.click("#fSignin [data-pw]");
  assert.equal(await page.getAttribute("#fSignin [name=password]", "type"), "password");
  const ac = async (form) => page.$$eval(`${form} input:not([type=hidden])`, els => els.filter(e => !e.hidden).map(e => [e.name, e.getAttribute("autocomplete"), e.labels.length]));
  assert.deepEqual(await ac("#fSignin"), [["email", "email", 1], ["password", "current-password", 1]]);
  await page.click('[data-auth="signup"]'); await page.waitForSelector("#fSignup");
  assert.deepEqual(await ac("#fSignup"), [["name", "given-name", 1], ["email", "email", 1], ["password", "new-password", 1]]);
  assert.equal(await page.getAttribute("#fSignup [name=password]", "aria-describedby"), "suPwHelp", "the 8-character rule is read out with the box");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Google: one button on sign in and create account when it's switched on, none when it isn't; it leaves for Google and comes back here", { skip }, async () => {
  let { page, errors, ctx } = await out({ init: { providers: { google: true } } });
  await page.waitForSelector("#fSignin ~ .au-alt [data-oauth]");
  assert.equal(await page.locator("[data-oauth]").count(), 1);
  await page.click('[data-auth="signup"]'); await page.waitForSelector("#fSignup ~ .au-alt [data-oauth=google]");
  await page.click("[data-oauth=google]");
  const o = await calls(page, "oauth");
  assert.equal(o.length, 1); assert.equal(o[0].provider, "google"); assert.ok(o[0].redirectTo.endsWith("/"));
  assert.deepEqual(errors, []); await ctx.close();
  ({ page, errors, ctx } = await out());
  await page.waitForTimeout(200);
  assert.equal(await page.locator("[data-oauth]").count(), 0, "no Google button when it isn't switched on");
  await ctx.close();
});

test("forgot password → reset link → check your email → back to sign in; email link sign-in still offered", { skip }, async () => {
  const { page, errors, ctx } = await out();
  await page.click('[data-auth="forgot"]'); await page.waitForSelector("#fForgot");
  assert.equal(await page.textContent("#auth h1"), "Reset your password");
  await page.fill("#fForgot [name=email]", "jarden@example.com"); await page.click('#fForgot button[type="submit"]');
  await page.waitForSelector('.au[data-au="check"]');
  assert.match(await page.textContent("#auth .au"), /If there’s an account for jarden@example\.com, a reset link is on its way/, "never says whether an account exists");
  assert.equal((await calls(page, "resetPassword")).length, 1);
  await page.click('[data-auth="signin"]'); await page.waitForSelector("#fSignin");
  await page.click('[data-auth="codein"]'); await page.waitForSelector("#fCodeIn");
  await page.fill("#fCodeIn [name=email]", "jarden@example.com"); await page.click('#fCodeIn button[type="submit"]');
  await page.waitForSelector("#vWait");
  assert.match(await msg(page), /If there’s an account for jarden@example\.com/);
  assert.deepEqual(errors, []); await ctx.close();
});

test("offline: signing in says to check the connection; an expired sign-in returns here with a clear message", { skip }, async () => {
  let { page, errors, ctx } = await out();
  await ctx.setOffline(true);
  await page.fill("#fSignin [name=email]", "jarden@example.com"); await page.fill("#fSignin [name=password]", "secret123");
  await page.click('#fSignin button[type="submit"]');
  await page.waitForFunction(() => /Check your connection/.test(document.querySelector("#authMsg").textContent));
  assert.equal(await page.isEnabled('#fSignin button[type="submit"]'), true, "ready to try again");
  await ctx.close();
  ({ page, errors, ctx } = await open(null, { init: { households: [], createMode: "expired" }, waitFor: "#fHousehold", hash: "", device: dev() }));
  await page.check('#fHousehold input[name="obmode"][value="solo"]'); await page.fill('#fHousehold [name="me"]', "Sam");
  await page.click('#fHousehold button[type="submit"]');
  await page.waitForSelector("#fSignin");
  assert.match(await msg(page), /session has expired/);
  await shot(page, "expired-390-light");
  await ctx.close();
});

test("browser Back and Forward move between welcome, sign in, reset and create account", { skip }, async () => {
  const { page, errors, ctx } = await out({ waitFor: '.au[data-au="welcome"]', welcome: true });
  await page.click('.au-acts [data-auth="signin"]'); await page.waitForSelector("#fSignin");
  await page.click('[data-auth="forgot"]'); await page.waitForSelector("#fForgot");
  await page.goBack(); await page.waitForSelector("#fSignin");
  await page.goBack(); await page.waitForSelector('.au[data-au="welcome"]');
  await page.goForward(); await page.waitForSelector("#fSignin");
  await page.click('[data-auth="signup"]'); await page.waitForSelector("#fSignup");
  await page.click(".au-back"); await page.waitForSelector('.au[data-au="welcome"]');
  assert.deepEqual(errors, []); await ctx.close();
});

test("someone remembered on this device: 'Welcome back, Jarden', straight to the password; 'Not Jarden?' switches account", { skip }, async () => {
  const { page, errors, ctx } = await out({ storage: { "mb-welcome": JSON.stringify({ name: "Jarden", email: "jarden@example.com" }) } });
  assert.equal(await page.textContent("#auth h1"), "Welcome back, Jarden");
  assert.equal(await page.evaluate(() => document.activeElement.name), "password");
  assert.equal(await page.locator("#auth .au-back").count(), 0, "nowhere to go back to");
  assert.equal(await page.getAttribute('#fSignin input[name="username"]', "autocomplete"), "username", "password managers know which account");
  await shot(page, "remembered-390-light");
  await page.click('[data-auth="notme"]');
  await page.waitForSelector("#fSignin [name=email]:not([type=hidden])");
  assert.equal(await page.evaluate(() => localStorage.getItem("mb-welcome")), null);
  assert.deepEqual(errors, []); await ctx.close();
});

test("the keyboard (simulated by a shorter screen): the heading doesn't jump, the box and the button stay reachable", { skip }, async () => {
  const { page, errors, ctx } = await out({ w: 375, h: 667 });
  await page.focus("#fSignin [name=password]");
  const before = await page.$eval("#auth h1", el => el.getBoundingClientRect().top);
  await page.setViewportSize({ width: 375, height: 360 });
  const after = await page.$eval("#auth h1", el => el.getBoundingClientRect().top);
  assert.equal(after, before, "no layout jump");
  await page.$eval('#fSignin button[type="submit"]', el => el.scrollIntoView({ block: "nearest" }));
  const b = await page.$eval('#fSignin button[type="submit"]', el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, ih: innerHeight }; });
  assert.ok(b.top >= 0 && b.bottom <= b.ih, "Sign in can be reached above the keyboard");
  assert.deepEqual(errors, []); await ctx.close();
});

test("sizes and themes: 320, 390, 430, tablet and desktop, light and dark: nothing sideways or cut, comfortable sizes, no iPhone zoom", { skip }, async () => {
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [820, 1180], [1440, 900]]) {
    for (const scheme of ["light", "dark"]) {
      const tag = `${w}-${scheme}`;
      const { page, errors, ctx } = await out({ w, h, scheme, waitFor: '.au[data-au="welcome"]', welcome: true, init: { providers: { google: true } } });
      for (const m of ["welcome", "signin", "signup", "forgot", "codein"]) {
        if (m === "signin") await page.evaluate(() => localStorage.setItem("mb-welcome-seen", "1"));
        if (m !== "welcome") { await page.evaluate(m => import("./js/ui/auth.js").then(a => a.showAuth(m)), m); await page.waitForSelector(`.au[data-au="${m}"]`); }
        const r = await page.evaluate(() => {
          const au = document.querySelector("#auth .au");
          const small = [...au.querySelectorAll(".au-btn, .au-link, .au-back, .au-eye, .au-input")].filter(e => e.offsetParent).map(e => [e.className, e.getBoundingClientRect().height]).filter(([, hh]) => hh < 44);
          const zoom = [...au.querySelectorAll("input")].filter(e => !e.hidden && e.type !== "hidden" && parseFloat(getComputedStyle(e).fontSize) < 16).length;
          const cut = [...au.querySelectorAll("h1, .au-btn, .au-lead")].filter(e => e.scrollWidth > e.clientWidth + 1).length;
          return { wide: document.documentElement.scrollWidth > innerWidth, small, zoom, cut, bg: getComputedStyle(document.querySelector("#auth")).backgroundColor, brand: au.querySelectorAll(".logo, .auth-brand").length };
        });
        const at = `${m} ${tag}: ${JSON.stringify(r)}`;
        assert.equal(r.wide, false, at); assert.deepEqual(r.small, [], at); assert.equal(r.zoom, 0, at); assert.equal(r.cut, 0, at); assert.equal(r.brand, 0, at);
        assert.equal(r.bg, scheme === "dark" ? "rgb(16, 22, 38)" : "rgb(242, 244, 251)", at);
        if (m === "welcome" && w < 700) {
          const f = await page.evaluate(() => { const a = document.querySelector('.au-acts [data-auth="signin"]').getBoundingClientRect(); return a.bottom <= innerHeight + 1; });
          assert.ok(f, `both welcome actions on screen without scrolling at ${tag}`);
        }
        if ([320, 390, 1440].includes(w) && ["welcome", "signin", "signup"].includes(m)) await shot(page, `${m}-${tag}`);
      }
      assert.deepEqual(errors, []); await ctx.close();
    }
  }
});

test("motion: a gentle entrance between screens when motion is on; none with Reduce Motion (device or app setting)", { skip }, async () => {
  let { page, errors, ctx } = await out({ waitFor: '.au[data-au="welcome"]', welcome: true, motion: "no-preference" });
  assert.equal(await page.$eval(".au-demo-bar i", el => getComputedStyle(el).animationName), "auGrow");
  await page.click('.au-acts [data-auth="signin"]'); await page.waitForSelector("#fSignin");
  assert.equal(await page.$eval("#auth .au", el => el.hasAttribute("data-enter")), true);
  assert.equal(await page.$eval("#auth .au-body", el => getComputedStyle(el).animationName), "auIn");
  await page.evaluate(() => document.documentElement.setAttribute("data-motion", "reduce"));
  await page.click('[data-auth="forgot"]'); await page.waitForSelector("#fForgot");
  assert.equal(await page.$eval("#auth .au", el => el.hasAttribute("data-enter")), false, "the app's own Reduce Motion");
  await ctx.close();
  ({ page, errors, ctx } = await out({ waitFor: '.au[data-au="welcome"]', welcome: true, motion: "reduce" }));
  assert.equal(await page.$eval(".au-demo-bar i", el => getComputedStyle(el).animationName), "none");
  await page.click('.au-acts [data-auth="signin"]'); await page.waitForSelector("#fSignin");
  assert.equal(await page.$eval("#auth .au", el => el.hasAttribute("data-enter")), false, "the device's Reduce Motion");
  assert.deepEqual(errors, []); await ctx.close();
});

test("signing out: no household names or amounts on the way to the sign-in screen", { skip }, async () => {
  const watch = () => { window.__seen = []; new MutationObserver(() => { const a = document.querySelector("#auth"); if (a && !a.hidden) window.__seen.push(a.textContent); }).observe(document, { childList: true, subtree: true, characterData: true }); };
  const { page, errors, ctx } = await open(null, { init: { households: [{ id: "hh-1", name: "Harbour flat", role: "owner", budget: RICH_V3 }] }, waitFor: "#app .home", hash: "home", device: dev(), initScript: watch });
  await settle(page); // (the older test budget is upgraded and saved first; with unsaved edits, signing out asks first)
  await page.evaluate(() => { window.__seen = []; });
  await page.evaluate(() => import("./js/ui/auth.js").then(a => a.signOut()));
  await page.waitForSelector("#fSignin");
  const seen = await page.evaluate(() => window.__seen);
  assert.ok(seen.length > 0);
  for (const t of seen) assert.doesNotMatch(t, /Harbour|\$\d/, t.slice(0, 120));
  assert.equal(await page.isHidden("#app .home") || !(await page.isVisible("#app .home")), true);
  assert.deepEqual(errors, []); await ctx.close();
});

test("the smallest phone (320×568): the welcome fits without scrolling with any font, not just Inter", { skip }, async () => {
  // GitHub's test machine has no Inter, so phones' own fonts and wider fallbacks are checked here on purpose
  for (const fam of ["", "DejaVu Sans", "Liberation Sans"]) {
    const { page, errors, ctx } = await out({ w: 320, h: 568, waitFor: '.au[data-au="welcome"]', welcome: true });
    if (fam) await page.addStyleTag({ content: `#auth *{ font-family:"${fam}" !important; }` });
    const r = await page.evaluate(() => ({ btn: document.querySelector('.au-acts [data-auth="signin"]').getBoundingClientRect().bottom, scroll: document.querySelector("#auth").scrollHeight - innerHeight }));
    assert.ok(r.btn <= 568 && r.scroll <= 0, `${fam || "Inter"}: ${JSON.stringify(r)}`);
    if (!fam) await shot(page, "welcome-320x568");
    assert.deepEqual(errors, []); await ctx.close();
  }
});
