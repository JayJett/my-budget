/* Renders the Phase 14A mockups to PNG. Run: node docs/phase-14a/tools/render.mjs [screen...] */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const DIR = fileURLToPath(new URL("../", import.meta.url));
const PHONE = ["home", "home-fab", "budget", "budget-selected", "budget-viewer", "budget-a", "budget-c", "expenses", "expenses-add-1", "expenses-add-2", "goals", "goals-detail", "goals-empty", "wealth", "wealth-add"];
const only = process.argv.slice(2);
const b = await chromium.launch();
async function shot(s, t, w, h, name, full = false, scale = 2) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, colorScheme: t });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto(`file://${DIR}mockups/index.html?s=${s}&t=${t}`); await p.waitForTimeout(120);
  await p.screenshot({ path: `${DIR}shots/${name}.png`, fullPage: full });
  if (errs.length) console.error(s, errs); await ctx.close();
}
for (const s of PHONE) { if (only.length && !only.includes(s)) continue;
  for (const t of ["light", "dark"]) await shot(s, t, 390, 844, `${s}-390-${t}`);
  if (["home", "budget", "expenses", "goals", "wealth"].includes(s)) await shot(s, "light", 390, 844, `${s}-390-light-full`, true);
}
if (!only.length || only.includes("small")) for (const s of ["home", "budget", "goals"]) await shot(s, "light", 320, 700, `${s}-320-light`);
if (!only.length || only.includes("desktop")) { await shot("desktop", "light", 1440, 1000, "budget-desktop-light", false, 1); await shot("desktop", "dark", 1440, 1000, "budget-desktop-dark", false, 1); }
await b.close();
