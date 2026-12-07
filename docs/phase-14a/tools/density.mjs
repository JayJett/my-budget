/* Counts what a person has to process on the first screen (390x844, above the nav) of 14A vs 14A.1.
   words: visible words; figures: visible $ amounts and %; surfaces: boxes with their own background, border or shadow
   (cards, tiles, pills, chips, bars count once each); icons: visible SVG icons. Header and nav excluded. */
import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const D = fileURLToPath(new URL("../", import.meta.url));
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
const count = () => {
  const vis = r => r.width > 0 && r.height > 0 && r.top < 844 - 80 && r.bottom > 60 && r.left < 390;
  let words = 0, figs = 0, surfaces = 0, icons = 0;
  const skip = el => el.closest(".nav,.top,.appbar");
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) { const el = n.parentElement; if (!el || skip(el) || el.closest("svg")) continue; const t = n.textContent.trim(); if (!t) continue; const rg = document.createRange(); rg.selectNodeContents(n); if (!vis(rg.getBoundingClientRect())) continue; words += t.split(/\s+/).length; figs += (t.match(/\$[\d,.]+k?|\d+%/g) || []).length; }
  for (const el of document.querySelectorAll("body *")) { if (skip(el) || el.matches(".scrim,.screen,#root")) continue; const r = el.getBoundingClientRect(); if (!vis(r)) continue;
    if (el.tagName.toLowerCase() === "svg") { if (el.classList.contains("i")) icons++; continue; } if (el.closest("svg")) continue; const cs = getComputedStyle(el);
    const bg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none", bd = cs.borderTopWidth !== "0px" && cs.borderStyle !== "none" && r.height > 4 && !el.matches(".r"), sh = cs.boxShadow !== "none" && !/inset/.test(cs.boxShadow);
    if ((bg || bd || sh) && !(el.parentElement && el.parentElement.closest(".bar,.stack"))) surfaces++; }
  return { words, figs, surfaces, icons };
};
const rows = [];
for (const [tab, v1, v2] of [["Home", "home", "home"], ["Budget", "budget", "budget"], ["Expenses", "expenses", "expenses"], ["Goals", "goals", "goals"], ["Wealth", "wealth", "wealth"]]) {
  await p.goto(`file://${D}mockups/index.html?s=${v1}`); const a = await p.evaluate(count);
  await p.goto(`file://${D}mockups/v2.html?s=${v2}`); const c = await p.evaluate(count);
  rows.push(`| ${tab} | ${a.words} → **${c.words}** | ${a.figs} → **${c.figs}** | ${a.surfaces} → **${c.surfaces}** | ${a.icons} → **${c.icons}** |`);
}
console.log("| Tab | Words | Figures ($, %) | Boxes (cards, tiles, chips, pills) | Icons |\n|---|---|---|---|---|\n" + rows.join("\n"));
await b.close();
