/* Phase 7B: Moni Money, and who sees setup. Uses the fake Supabase: no real accounts or households are made.

   Phase 13C.1 replaced the three-step setup these tests used to walk through. Its checks now live in
   phase13c1.test.js: one person start to finish (test 1), a couple and a partner's pay later (2, 3),
   required answers and Back (4), no income yet / no bills (3, 6), a failed save and Try again (10),
   and every step at 320–1440px (13). "Set up later" no longer exists: a new household is set up before
   its budget opens (an existing budget never sees setup: test 9). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setup, skip, open, fake } from "./helpers.js";

setup();
const writes = page => fake(page, () => window.__fake.rpcCalls.filter(c => c.name === "apply_budget_ops").length);

test("someone joining a household that's already set up goes straight to its budget (no setup)", { skip }, async () => {
  const { page, ctx } = await open(null, { init: { households: [], invite: { id: "hh-inv", name: "Mum’s budget", role: "editor", budget: { version: 4, note: "", viewAs: "fortnight", people: { p1: { id: "p1", name: "Mum", pay: 1000, freq: "fortnightly", payday: "", colour: "blue", pos: 1 } }, accounts: {}, nw: { reviewed: "", accounts: {} }, spend: {}, goals: { ef: { id: "ef", name: "Emergency Fund" }, joint: {}, personal: { p1: {} } }, invest: { rate: 0.07, growth: 0, fee: 0 } } } }, waitFor: "#app .viewas" });
  assert.equal(await page.locator(".ob, .su").count(), 0);
  assert.equal(await writes(page), 0, "nothing of theirs is replaced");
  await ctx.close();
});

test("your colour choice is kept while setting up (setup itself is always Indigo)", { skip }, async () => {
  const { page, ctx } = await open({}, { waitFor: ".su", width: 390, init: { budget: {}, meta: { accent: "lavender" } } });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), "lavender");
  await ctx.close();
});

test("Moni Money: the name in the tab, the Home Screen and sign-in", { skip }, async () => {
  const { page, ctx } = await open(null, { init: { signedOut: true }, waitFor: "#fSignin" });
  assert.equal(await page.title(), "Moni Money");
  assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-title"]', "content"), "Moni Money");
  assert.equal(await page.locator("#auth .auth-brand, #auth .logo").count(), 0, "(Phase 13C.1.2) no logo or wordmark on sign-in; the name is in the title and Home Screen");
  const manifest = JSON.parse(readFileSync(new URL("../../manifest.webmanifest", import.meta.url), "utf8"));
  assert.deepEqual([manifest.name, manifest.short_name], ["Moni Money", "Moni Money"]);
  await ctx.close();
});
