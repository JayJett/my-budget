/* Phase 13A: visual polish. Navigation, header and drawers, the move to Indigo, page titles and the
   Home greeting, default household and goal icons, disclosures and tours. Presentation only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored } from "../../js/model/schema.js";
import { setup, skip, SHOTS, open, settle, fake } from "./helpers.js";

setup();
const ALL_DONE = { "mb-tours-u-me": JSON.stringify({ tabs: Object.fromEntries(["budget", "networth", "spending", "goals", "invest", "progress"].map(t => [t, "done"])) }) };
const phone = { device: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } };
const rich = () => toStored(migrate(RICH_V3));
const go = async (page, h) => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(350); };
const accent = page => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().toLowerCase());

test("every account moves to Indigo once; a colour chosen afterwards sticks", { skip }, async () => {
  // an older account that had chosen Mint (or never chose): Indigo, recorded on the login
  const a = await open(null, { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home", init: { budget: rich(), accent: "mint", legacyLook: true } });
  await a.page.waitForFunction(() => window.__fake.authCalls.some(c => c.name === "updateUser" && c.data && c.data.lookV === 13));
  assert.equal(await accent(a.page), "#414cc5");
  const sent = await fake(a.page, () => window.__fake.authCalls.filter(c => c.name === "updateUser").map(c => c.data));
  assert.ok(sent.some(d => d.accent === "indigo" && d.lookV === 13), JSON.stringify(sent));
  assert.deepEqual(a.errors, []); await a.ctx.close();
  // someone who picked Mint after the move keeps it
  const b = await open(null, { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home", init: { budget: rich(), accent: "mint", meta: { lookV: 13 } } });
  await b.page.waitForTimeout(300);
  assert.equal(await b.page.evaluate(() => document.documentElement.dataset.accent), "mint");
  assert.deepEqual(b.errors, []); await b.ctx.close();
});

test("navigation: the selected tab is colour and weight only, no box behind it", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "budget" });
  await settle(page);
  const r = await page.evaluate(() => {
    const sel = document.querySelector('#tabs .tab[aria-selected="true"]'), other = document.querySelector('#tabs .tab[aria-selected="false"]');
    const bg = e => getComputedStyle(e).backgroundColor;
    return { ti: bg(sel.querySelector(".ti")), tab: bg(sel), selColour: getComputedStyle(sel).color, otherColour: getComputedStyle(other).color, weight: getComputedStyle(sel).fontWeight };
  });
  assert.equal(r.ti, "rgba(0, 0, 0, 0)"); assert.equal(r.tab, "rgba(0, 0, 0, 0)");
  assert.notEqual(r.selColour, r.otherColour);
  assert.ok(Number(r.weight) >= 700);
  assert.deepEqual(errors, []); await ctx.close();
});

test("header: no 'Moni Money', a house for the household, a quiet save status; Settings slides in from the right", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home" });
  await settle(page);
  assert.doesNotMatch(await page.textContent(".top"), /Moni Money/);
  assert.equal(await page.textContent(".top .brand-t"), "Test household");
  assert.equal(await page.locator(".top .hh-av svg").count(), 1, "a house icon, not a letter");
  assert.equal((await page.textContent(".top .hh-av")).trim(), "");
  assert.equal(await page.isVisible("#saveState"), false, "nothing to say while everything's saved");
  await page.click("#menuBtn"); await page.waitForSelector(".drawer.dr-menu:not([hidden])");
  await page.waitForTimeout(400);
  const box = await page.locator(".drawer.dr-menu").boundingBox();
  assert.ok(Math.abs(box.x + box.width - 390) < 2, `the drawer sits on the right (${box.x}, ${box.width})`);
  assert.match(await page.getAttribute(".drawer.dr-menu", "class"), /dr-right/);
  assert.deepEqual(errors, []); await ctx.close();
});

test("pages: no big titles (still there for screen readers); Home says Kia ora with your first name", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home" });
  await settle(page);
  assert.equal(await page.textContent("#homeRoot .ho-greet"), "Kia ora, Jarden");
  assert.doesNotMatch(await page.textContent(".ho-pay"), /Take-home pay/);
  for (const [h, t] of [["budget", "Budget"], ["expenses", "Expenses"], ["goals", "Goals"], ["wealth/accounts", "Wealth"]]) {
    await go(page, h);
    assert.equal(await page.locator("#app .ind-title").count(), 0, `${h}: no visible title`);
    assert.equal(await page.locator(`#app h2.sr-only:text-is("${t}")`).count(), 1, `${h}: a heading for screen readers`);
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test("goals and households default to symbols, not letters; disclosures share one style", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "goals", waitFor: "#app .gl-page" });
  await settle(page);
  const badges = await page.$$eval("#app .gl-card .gl-badge, #app [class*='gl-ic']", e => e.map(x => x.textContent.trim()));
  assert.ok(badges.every(t => !/^[A-Z]$/.test(t)), `no letter badges: ${JSON.stringify(badges)}`);
  for (const h of ["goals", "expenses", "wealth/accounts", "wealth/investments", "wealth/history"]) {
    await go(page, h);
    const s = await page.$$eval("#app details.ind-detail:not([hidden]) > summary", e => e.filter(x => x.offsetParent).map(x => { const c = getComputedStyle(x), m = getComputedStyle(x, "::after"); return { h: Math.round(x.getBoundingClientRect().height), disp: c.display, chevron: m.content !== "none" && m.content !== "" }; }));
    s.forEach(x => { assert.ok(x.h >= 48, `${h}: tall enough (${x.h})`); assert.equal(x.disp, "flex"); assert.ok(x.chevron, `${h}: a chevron`); });
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test("no old green anywhere a person can see, light and dark", { skip }, async () => {
  for (const scheme of ["light", "dark"]) {
    const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home" });
    await page.emulateMedia({ colorScheme: scheme }); await settle(page);
    for (const h of ["home", "budget", "expenses", "goals", "wealth/accounts", "wealth/investments", "wealth/history"]) {
      await go(page, h);
      const greens = await page.evaluate(() => {
        // the old palette's greens (accent, hero, success): hue 130–175, not a person's or an object's chosen colour
        const hue = s => { const m = s.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/); if (!m || (m[4] !== undefined && Number(m[4]) < .2)) return null;
          const [r, g, b] = [m[1], m[2], m[3]].map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .12) return null;
          const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
        return [...document.querySelectorAll(".top *, #app *, #tabs *")].filter(e => e.offsetParent && !e.closest("[data-oc],.person,[class*='pc-'],svg,.viz,.flow-wrap,canvas,[style*='background']"))
          .flatMap(e => { const c = getComputedStyle(e); return [c.color, c.backgroundColor].map(v => [e.className, v, hue(v)]); })
          .filter(([, , h]) => h !== null && h >= 130 && h <= 175).slice(0, 5);
      });
      assert.deepEqual(greens, [], `${scheme} ${h}`);
    }
    await page.screenshot({ path: join(SHOTS, `p13a-${scheme}-history.png`) });
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test("Wealth: the over-earmark note and badge are amber warnings; Edit assumptions is full width (13A.1)", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "wealth/accounts", waitFor: "#app .nw-page" });
  await settle(page);
  const c = await page.evaluate(() => {
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), probe = document.createElement("i");
    document.body.append(probe); const rgb = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
    const note = document.querySelector(".nw-over.on"), chip = document.querySelector(".ex-row .chip.bad");
    const out = { note: getComputedStyle(note).backgroundColor, chip: chip && getComputedStyle(chip).backgroundColor, warnSoft: rgb("--warn-soft") };
    probe.remove(); return out;
  });
  assert.equal(c.note, c.warnSoft, "the note is amber, not pink");
  assert.equal(c.chip, c.warnSoft, "the row badge matches it");
  await go(page, "wealth/investments");
  const b = await page.evaluate(() => { const btn = document.querySelector(".iv-edit"), side = btn.parentElement; return [btn.getBoundingClientRect().width, side.getBoundingClientRect().width]; });
  assert.ok(Math.abs(b[0] - b[1]) < 2, `Edit assumptions fills its column (${b})`);
  assert.deepEqual(errors, []); await ctx.close();
});
