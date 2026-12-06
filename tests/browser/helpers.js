/* Shared helpers for the browser tests: a tiny web server for the app, Chromium, and the fake Supabase. */
import { before, after } from "node:test";
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) { /* skipped below */ }
export const skip = !chromium && "Playwright isn't installed";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const SHOTS = join(ROOT, "tests/browser/screenshots");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
let server, base, browser;
let swExtra = "";
/** Pretend a new version was published: the service worker file changes. */
export const publishNewVersion = () => { swExtra += `\n// new version ${Date.now()}`; };

/** Call once per test file: starts the web server and browser before the tests, stops them after. */
export function setup(launchOptions = {}) {
before(async () => {
  if (skip) return;
  server = http.createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    // The app's own copy of Supabase is swapped for the fake, so nothing reaches the real database.
    const file = /supabase-js-[\d.]+[\/\\]supabase\.js$/.test(p) ? join(ROOT, "tests/browser/fake-supabase.js")
      : join(ROOT, p === "/" || p === "\\" ? "index.html" : p);
    try {
      let body = await readFile(file);
      if (p.endsWith("sw.js") && swExtra) body = Buffer.concat([body, Buffer.from(swExtra)]);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || (file.endsWith(".webmanifest") ? "application/manifest+json" : "text/plain"), "cache-control": "no-store" });
      res.end(body);
    }
    catch { res.writeHead(404); res.end("not found"); }
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch(launchOptions);
  await mkdir(SHOTS, { recursive: true });
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });
}

/** Open the app with a given saved budget (or a full fake setup via opts.init).
    Returns the page and a list of errors seen. waitFor: what to wait for before returning. */
export async function open(budget, { width = 1280, seq = 0, init = null, waitFor = "#app .viewas", storage = null, device = null, welcome = false, motion = "reduce", initScript = null, hash = "budget", clock = null } = {}) {
  // Phase 7C redesign: someone new sees the welcome slides first. Older tests start as someone who has
  // already been past them on this device (pass welcome: true to see them).
  if (!welcome) storage = { "mb-welcome-seen": "1", ...(storage || {}) };
  // Reduced motion: sheets appear in place, so tests can measure them straight away (and the setting is exercised).
  const ctx = await browser.newContext({ ...(device ? { ...device } : { viewport: { width, height: 900 } }), reducedMotion: motion });
  const page = await ctx.newPage();
  // Phase 10: tests that depend on the date can fix "now" (timers still run)
  if (clock) await page.clock.setFixedTime(clock);
  if (initScript) await (Array.isArray(initScript) ? page.addInitScript(initScript[0], initScript[1]) : page.addInitScript(initScript));
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: "text/css", body: "" }));
  await page.addInitScript(([i, st]) => { window.__FAKE_INIT = i; if (st) for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); }, [init || { budget, seq }, storage]);
  // Phase 9A: the app now opens on Home; older tests start on Budget, through its address (hash: "" for none)
  await page.goto(base + (hash ? "#" + hash : ""));
  try { await page.waitForSelector(waitFor, { timeout: 10000 }); }
  catch (e) {
    await page.screenshot({ path: join(SHOTS, "failed-to-load.png") });
    throw new Error(`The app didn't load. Page errors: ${errors.join(" | ") || "none"}. Screen: ${(await page.textContent("body")).replace(/\s+/g, " ").slice(0, 200)}`);
  }
  return { page, errors, ctx };
}
export const settle = page => page.waitForFunction(() => document.querySelector("#saveText")?.textContent === "Saved", null, { timeout: 5000 });
export const fake = (page, expr) => page.evaluate(expr);
/** Click a tab and wait until it's showing. */
export async function goTab(page, tab) {
  // Phase 9A: Net worth, Investments and Progress live under Wealth (Accounts, Investments, History)
  if (["networth", "invest", "progress"].includes(tab) && !(await page.locator(`.wl-nav [data-tab="${tab}"]`).count())) {
    await page.click('#tabs [data-tab="wealth"]'); await page.waitForSelector(".wl-nav");
  }
  await page.click(`[data-tab="${tab}"]`);
  await page.waitForSelector(`[data-tab="${tab}"][aria-selected="true"]`);
}
/** Type into a box the way a person does: click in, select what's there, type over it. */
export async function setField(page, sel, v) {
  const field = page.locator(sel).first();
  if (sel.startsWith("#sheet ") && !await field.isVisible() && await field.count()) {
    const detail = field.locator("xpath=ancestor::details[not(@open)][1]");
    if (await detail.count()) await detail.locator(":scope > summary").click();
  }
  await page.click(sel);
  await page.$eval(sel, el => el.select());
  if (v === "") await page.keyboard.press("Backspace"); else await page.keyboard.type(v);
}


/* Phase 10A: Budget's Rebalance and Reorder live in its "Manage" menu; adding a person is under "Pay details". */
export async function budgetManage(page, which) {
  await page.click(which === "rebalance" ? '.ind-page-head [data-rb-open]' : '.b-col > [data-reorder]');
  if (which === "reorder") await page.waitForSelector(".alloc-list.reordering");
}
export async function addPersonBtn(page) {
  if (!(await page.isVisible("[data-person-new]"))) await page.click("[data-inc-more]");
  await page.click("[data-person-new]");
}

/* Budget tab (UI phase 1): pay and allocations are edited in a sheet. */
export async function editPerson(page, id) {
  if (!(await page.isVisible("#incMore"))) await page.click("[data-inc-more]"); await page.click(`[data-edit-person="${id}"]`);
  await page.waitForSelector(`#sheet .bsheet [data-l="pp"][data-i="${id}"][data-f="name"]`);
}
export async function editAccount(page, id) {
  await page.click(`[data-edit-acc="${id}"]`);
  await page.waitForSelector(`#sheet .bsheet [data-l="acc"][data-i="${id}"][data-f="name"]`);
}
export async function closeSheet(page) {
  await page.click('#sheet [data-sheet="close"]');
  await page.waitForSelector("#sheet", { state: "hidden" });
}

/* Spending tab (UI phase 2): expenses are edited in a sheet. */
export async function editExpense(page, id) {
  await page.click(`[data-edit-sp="${id}"]`);
  await page.waitForSelector(`#sheet .bsheet [data-l="sp"][data-i="${id}"][data-f="name"]`);
}
/** Open an expense, type a new value into one of its boxes, and close the sheet again. */
export async function setExpense(page, id, field, value) {
  await editExpense(page, id);
  await setField(page, `#sheet [data-l="sp"][data-i="${id}"][data-f="${field}"]`, value);
  await closeSheet(page);
}

/* Net worth tab (UI phase 3): accounts are edited in a sheet. */
export async function editNetWorth(page, id) {
  await page.click(`[data-edit-nw="${id}"]`);
  await page.waitForSelector(`#sheet .bsheet [data-l="nw"][data-i="${id}"][data-f="balance"]`);
}

/* Goals tab (UI phase 3): goals are edited in a sheet. key: "ef", "gj" or "gp:<personId>". */
export async function editGoal(page, key, id) {
  await page.click(`[data-edit-goal="${key}"][data-i="${id}"]`);
  await page.waitForSelector(`#sheet .bsheet [data-l="${key}"][data-i="${id}"][data-f="target"]`);
}
/** Phase 13C.1: go through the five-step setup the quickest truthful way, for tests that only need to
    get into the app. Starts on the create-household screen, or on step 1/2 for a household with no budget yet.
    Pay is per person (people beyond the first can be left out: "they'll add it later"). Bills are
    [chipKey, amount, period] or none at all; accounts are [section, name, type, balance] ("none" ticked
    for a section with none); each payday place named in
    words. Ends on Home ("home"), Budget ("budget") or the done screen ("done"). */
export async function completeSetup(page, { mode = "solo", me = "Sam", them = "Alex", name = null, pay = [2000], freq = "fortnightly", payday = "2026-11-05", bills = [], accounts = [], to = "home" } = {}) {
  const nx = () => page.click('.su-foot [data-sa="next"]');
  const stage = n => page.waitForSelector(`.su[data-stage="${n}"]`);
  if (await page.locator("#fHousehold").count()) {
    await page.check(`#fHousehold input[name="obmode"][value="${mode}"]`);
    await page.fill('#fHousehold [name="me"]', me);
    if (mode === "with") await page.fill('#fHousehold [name="them"]', them);
    if (name) await page.fill('#fHousehold [name="name"]', name);
    await page.click('#fHousehold button[type="submit"]');
  } else if (await page.locator('.su[data-stage="1"]').count()) { // a household that exists but has no budget yet
    await page.check(`input[name="sumode"][value="${mode}"]`);
    await page.fill('[data-su="name.0"]', me);
    if (mode === "with") await page.fill('[data-su="name.1"]', them);
    await nx();
  }
  await stage(2);
  const people = await page.locator('[data-su^="pay."]').count();
  for (let i = 0; i < people; i++) {
    if (pay[i] == null) { await page.check(`input[data-su="later.${i}"]`); continue; }
    await page.fill(`[data-su="pay.${i}"]`, String(pay[i]));
    await page.check(`input[name="sufreq${i}"][value="${Array.isArray(freq) ? freq[i] : freq}"]`);
    await page.fill(`[data-su="payday.${i}"]`, Array.isArray(payday) ? payday[i] : payday);
  }
  await nx(); await stage(3);
  if (!bills.length) await page.check('input[data-su="noBills"]');
  for (const [key, amount, period] of bills) {
    await page.click(`.su-chips [data-sa="chip"][data-id="${key}"]`); await page.waitForSelector(".su-sheet");
    await page.fill('.su-sheet [data-sh="amount"]', String(amount));
    if (period) await page.check(`.su-sheet input[name="shper"][value="${period}"]`);
    await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
  }
  await nx(); await stage(4);
  for (const [sec, accName, type, balance, more = {}] of accounts) {
    await page.click(`.su [data-sa="acc-add"][data-id="${sec}"]`); await page.waitForSelector(".su-sheet");
    if (type && await page.locator('.su-sheet input[name="shtype"]').count()) await page.check(`.su-sheet input[name="shtype"][value="${type}"]`);
    if (more.kind !== undefined) await page.check(`.su-sheet input[name="shkind"][value="${more.kind || ""}"]`); // Phase 13C.3: what kind of debt
    if (more.home != null) await page.fill('.su-sheet [data-sh="home"]', String(more.home));
    await page.fill('.su-sheet [data-sh="name"]', accName);
    if (balance != null) await page.fill('.su-sheet [data-sh="balance"]', String(balance));
    await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
  }
  for (const k of ["bank", "invest", "debts"]) if (!accounts.some(a => a[0] === k)) await page.check(`input[data-su="none.${k}"]`);
  await nx(); await stage(5);
  const name1 = async (sel, label) => {
    await page.locator(sel).first().click(); await page.waitForSelector(".su-sheet");
    await page.selectOption('.su-sheet [data-sh="dest"]', "label"); await page.fill('.su-sheet [data-sh="label"]', label);
    await page.click('.su-sheet [data-sa="sheet-ok"]'); await page.waitForSelector(".su-sheet", { state: "detached" });
  };
  const payers = await page.locator('input[name="supayer"]').evaluateAll(L => L.map(i => i.value));
  for (const pid of payers.length ? payers : [null]) {
    if (pid) await page.check(`input[name="supayer"][value="${pid}"]`);
    await name1('.su [data-sa="src"]', "Everyday account");
  }
  const miss = 'section[aria-labelledby="suDayH"] [data-sa="alloc"]:has(.su-ic.warn), section[aria-labelledby="suPlanH"] [data-sa="alloc"]:has-text("Choose where it goes")';
  for (let i = 0; i < 12 && await page.locator(miss).count(); i++) await name1(miss, "Savings account");
  await page.click('.su-foot [data-sa="confirm"]'); await page.waitForSelector(".su-done");
  if (to === "done") return;
  await page.click('.su-foot [data-sa="home"]'); await page.waitForSelector("#app .home");
  if (to === "budget") { await page.click('#tabs [data-tab="budget"]'); await page.waitForSelector("#app .b-income"); }
}
