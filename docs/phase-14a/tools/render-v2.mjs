/* Renders the Phase 14A.1 mockups. Run: node docs/phase-14a/tools/render-v2.mjs */
import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const D = fileURLToPath(new URL("../", import.meta.url));
const b = await chromium.launch();
async function shot(s, t, w, h, name, full = false) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: t });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto(`file://${D}mockups/v2.html?s=${s}&t=${t}`); await p.waitForTimeout(100);
  await p.screenshot({ path: `${D}shots-v2/${name}.png`, fullPage: full }); if (errs.length) console.error(s, errs); await ctx.close();
}
const TABS = ["home", "budget", "expenses", "goals", "wealth"];
for (const s of [...TABS, "home-fab", "budget-selected"]) for (const t of ["light", "dark"]) await shot(s, t, 390, 844, `${s}-390-${t}`);
for (const s of TABS) { await shot(s, "light", 390, 844, `${s}-390-light-full`, true); await shot(s, "light", 320, 700, `${s}-320-light`); await shot(s, "light", 430, 932, `${s}-430-light`); }
await b.close();
