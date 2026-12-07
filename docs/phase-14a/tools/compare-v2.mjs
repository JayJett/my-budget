/* Three-way (current, 14A, 14A.1) "current vs proposed" images per tab. Run after current.test.mjs and render.mjs. */
import { createRequire } from "node:module"; import { writeFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const D = fileURLToPath(new URL("../", import.meta.url));
const TABS = [["home", "Home"], ["budget", "Budget"], ["expenses", "Expenses"], ["goals", "Goals"], ["wealth", "Wealth"]];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 1 });
for (const t of ["light", "dark"]) for (const [k, label] of TABS) {
  const bg = t === "dark" ? "#05070F" : "#E4E6EF", fg = t === "dark" ? "#EEF0FA" : "#131A33";
  const col = (src, cap) => `<figure style="margin:0"><figcaption style="font:700 18px system-ui;margin:0 0 10px;color:${fg}">${cap}</figcaption><img src="file://${src}" style="width:340px;border-radius:24px;box-shadow:0 4px 20px rgba(0,0,0,.25);display:block"></figure>`;
  writeFileSync(`${D}compare-v2/_tmp.html`, `<body style="margin:0;padding:28px;background:${bg};display:flex;flex-direction:column;gap:14px;width:max-content"><div style="font:800 24px system-ui;color:${fg}">${label} · ${t}</div><div style="display:flex;gap:40px">${col(`${D}current/${k}-390-${t}.png`, "Current app")}${col(`${D}shots/${k}-390-${t}.png`, "14A (rejected)")}${col(`${D}shots-v2/${k}-390-${t}.png`, "14A.1 (revised)")}</div></body>`);
  await p.goto(`file://${D}compare-v2/_tmp.html`); await p.waitForTimeout(200);
  await p.screenshot({ path: `${D}compare-v2/${k}-${t}.png`, fullPage: true });
}
await b.close(); (await import("node:fs")).unlinkSync(`${D}compare-v2/_tmp.html`);
