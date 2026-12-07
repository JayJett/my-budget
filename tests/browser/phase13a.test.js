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

// Phase 13A.2: Indigo is the default for people without a colour of their own; a colour someone chose is
// never replaced (Phase 13A's one-time move to Indigo is gone).
const sends = page => fake(page, () => window.__fake.authCalls.filter(c => c.name === "updateUser").map(c => c.data));
const legacy = (extra = {}) => open(null, { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home", init: { budget: rich(), legacyLook: true, ...extra.init }, ...(extra.storage ? { storage: { ...ALL_DONE, ...extra.storage } } : {}) });

test("accents: a colour someone chose is kept, older accounts included, and nothing is sent to change it", { skip }, async () => {
  for (const choice of ["mint", "lavender", "coral"]) {
    const o = await legacy({ init: { accent: choice } });
    await o.page.waitForTimeout(400);
    assert.equal(await o.page.evaluate(() => document.documentElement.dataset.accent), choice, `${choice} kept`);
    assert.ok(!(await sends(o.page)).some(d => d && "accent" in d), "no accent is written on sign-in");
    assert.deepEqual(o.errors, []); await o.ctx.close();
  }
});

test("accents: without a colour of their own, people see Indigo, even if this device kept the old Mint default", { skip }, async () => {
  // a copy written on this device before 13A holds the colour that was SHOWN (the old default), not a choice
  const o = await legacy({ storage: { "mb-accent-u-me": JSON.stringify({ accent: "mint", theme: "dark", density: "comfortable", motion: "auto", feedback: "on", accentHex: "" }) } });
  await o.page.waitForTimeout(400);
  assert.equal(await accent(o.page), "#a6b5ff", "Indigo (dark mode's version, because their dark preference is kept)");
  assert.equal(await o.page.evaluate(() => document.documentElement.dataset.theme), "dark", "light/dark preference intact");
  assert.ok(!(await sends(o.page)).some(d => d && d.accent), "nothing chosen for them");
  assert.deepEqual(o.errors, []); await o.ctx.close();
});

test("accents: choosing a colour still works, is saved once, and survives a reload; the default never overwrites it", { skip }, async () => {
  const o = await legacy();
  await o.page.waitForTimeout(300);
  assert.equal(await accent(o.page), "#414cc5", "Indigo to start with");
  await o.page.evaluate(async () => { const { chooseAccent } = await import("./js/ui/accent.js"); chooseAccent("rose"); });
  await o.page.waitForFunction(() => window.__fake.authCalls.some(c => c.name === "updateUser" && c.data && c.data.accent === "rose"));
  assert.equal((await sends(o.page)).filter(d => d && "accent" in d).length, 1, "only the one choice was sent");
  await o.page.reload(); await o.page.waitForSelector("#app .home"); await o.page.waitForTimeout(400);
  assert.equal(await o.page.evaluate(() => document.documentElement.dataset.accent), "rose", "kept after reload");
  assert.ok(!(await sends(o.page)).some(d => d && "accent" in d), "and nothing overwrote it on the way back in");
  assert.deepEqual(o.errors, []); await o.ctx.close();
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

// Phase 14 (approved 14A.1 mockups): Home opens on the payday ring (no greeting; its heading is for screen readers),
// Budget, Expenses and Goals have one short visible title, and Wealth keeps its Accounts / Investments / History tabs.
test("pages: one short title each (Home and Wealth for screen readers); no greeting on Home", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home" });
  await settle(page);
  assert.equal(await page.locator("#homeRoot .ho-greet").count(), 0);
  assert.equal(await page.locator('#homeRoot h1.sr-only:text-is("Home")').count(), 1);
  assert.doesNotMatch(await page.textContent(".ho-pay"), /Take-home pay/);
  for (const [h, t] of [["budget", "Budget"], ["expenses", "Expenses"], ["goals", "Goals"]]) {
    await go(page, h);
    assert.equal(await page.locator(`#app h1.mx-title:text-is("${t}")`).count(), 1, `${h}: one visible title`);
    assert.equal(await page.locator("#app .ind-title").count(), 0, `${h}: no old big title`);
  }
  await go(page, "wealth/accounts");
  assert.equal(await page.locator(`#app h2.sr-only:text-is("Wealth")`).count(), 1, "wealth: a heading for screen readers");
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
        // (Phase 14: nor a goal tile's pastel from the approved 14A.1 palette, which is set per tile as --tile)
        const hue = s => { const m = s.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/); if (!m || (m[4] !== undefined && Number(m[4]) < .2)) return null;
          const [r, g, b] = [m[1], m[2], m[3]].map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .12) return null;
          const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
        return [...document.querySelectorAll(".top *, #app *, #tabs *")].filter(e => e.offsetParent && !e.closest("[data-oc],.person,[class*='pc-'],svg,.viz,.flow-wrap,canvas,[style*='background'],[style*='--tile']"))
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

test("motion: one set of timings, all zero under Reduced Motion (the phone's setting or the app's) (13A.2)", { skip }, async () => {
  const read = page => page.evaluate(() => { const r = getComputedStyle(document.documentElement), d = document.querySelector(".drawer"); return { std: r.getPropertyValue("--m-std").trim(), enter: r.getPropertyValue("--m-enter").trim(), sheet: r.getPropertyValue("--m-sheet").trim() }; });
  const a = await open(rich(), { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home", motion: "no-preference" });
  const m = await read(a.page);
  assert.deepEqual([m.std, m.enter], ["200ms", "280ms"]);
  assert.match(m.sheet, /var\(--m-enter\)|280ms/, "older timing names follow the shared ones");
  // the app's own Reduced motion setting
  await a.page.evaluate(() => { document.documentElement.dataset.motion = "reduce"; });
  assert.deepEqual(Object.values(await read(a.page)).slice(0, 2), ["0ms", "0ms"]);
  assert.deepEqual(a.errors, []); await a.ctx.close();
  // the phone's Reduce Motion
  const b = await open(rich(), { ...phone, storage: ALL_DONE, hash: "home", waitFor: "#app .home", motion: "reduce" });
  assert.deepEqual(Object.values(await read(b.page)).slice(0, 2), ["0ms", "0ms"]);
  assert.deepEqual(b.errors, []); await b.ctx.close();
});

test("320px: account details wrap between words and debts read '$6,000 owed' (13A.2)", { skip }, async () => {
  const { page, errors, ctx } = await open(rich(), { device: { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }, storage: ALL_DONE, hash: "wealth/accounts", waitFor: "#app .nw-page" });
  await settle(page);
  const r = await page.evaluate(() => {
    const owed = [...document.querySelectorAll(".ex-amt.owed")].map(e => e.innerText.replace(/\s+/g, " ").trim());
    return { owed, sideways: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  assert.equal(r.sideways, false);
  assert.ok(r.owed.every(t => /\$[\d,]+ owed$/.test(t)), JSON.stringify(r.owed));
  // the word "Investments" sits on one line (it used to split into "Investme" + "nts")
  const lines = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.ex-row .ex-sub [data-k$=".sub"]')].find(s => s.textContent === "Investments"), r = document.createRange();
    r.selectNodeContents(el.firstChild); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size;
  });
  assert.equal(lines, 1, "a whole word");
  assert.deepEqual(errors, []); await ctx.close();
});
