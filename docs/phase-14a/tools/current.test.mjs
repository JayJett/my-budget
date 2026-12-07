/* Captures the CURRENT app (main @ 728b5fd) with the synthetic Aroha & Sam household. Local only:
   the app runs against the fake Supabase from tests/browser, nothing reaches production.
   Run: node --test docs/phase-14a/tools/current.test.mjs */
import { test } from "node:test";
import { join } from "node:path";
import { toStored } from "../../../js/model/schema.js";
import { setup, open, settle, goTab } from "../../../tests/browser/helpers.js";
import { household, TODAY } from "./household.mjs";
setup();
const OUT = new URL("../current/", import.meta.url).pathname;
const dev = (w, scheme, phone = true) => ({ viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, colorScheme: scheme, timezoneId: "Pacific/Auckland", locale: "en-NZ" });
const TABS = [["home", "home"], ["budget", "budget"], ["spending", "expenses"], ["goals", "goals"], ["networth", "wealth"]];
const errs = [];
async function go(w, scheme, phone, hash = "home") {
  const r = await open(null, { init: { budget: toStored(household()), seq: 0, myName: "Aroha", households: [{ id: "hh-1", name: "Aroha & Sam", role: "owner", budget: toStored(household()), seq: 0 }] }, device: dev(w, scheme, phone), clock: new Date(TODAY), hash, waitFor: "#app .ho-big, #app .ind-amount" });
  await settle(r.page); return r;
}
for (const scheme of ["light", "dark"]) {
  test(`tabs 390 ${scheme}`, async () => {
    const { page, ctx, errors } = await go(390, scheme, true);
    for (const [tab, name] of TABS) {
      await goTab(page, tab); await page.waitForTimeout(200);
      await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); }); await page.mouse.move(1, 1);
      await page.screenshot({ path: join(OUT, `${name}-390-${scheme}.png`) });
      if (scheme === "light") await page.screenshot({ path: join(OUT, `${name}-390-${scheme}-full.png`), fullPage: true });
    }
    errs.push(...errors); await ctx.close();
  });
}
test("desktop 1280 light", async () => {
  const { page, ctx, errors } = await go(1280, "light", false);
  for (const [tab, name] of TABS) { await goTab(page, tab); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(200); await page.screenshot({ path: join(OUT, `${name}-1280-light.png`) }); }
  errs.push(...errors); await ctx.close();
});
test("320 light", async () => {
  const { page, ctx, errors } = await go(320, "light", true);
  for (const [tab, name] of TABS) { await goTab(page, tab); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(200); await page.screenshot({ path: join(OUT, `${name}-320-light.png`) }); }
  errs.push(...errors); await ctx.close();
});
test("no page errors", () => { if (errs.length) throw new Error(errs.join("\n")); });
