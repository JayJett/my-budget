/* Accent colours: every theme must be readable in light and dark mode (WCAG AA, 4.5:1 for text). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACCENTS, NEW_USER_ACCENT, DEFAULT_ACCENT } from "../js/ui/accent-list.js";

const css = readFileSync(new URL("../css/app.css", import.meta.url), "utf8");
const indigo = readFileSync(new URL("../css/indigo.css", import.meta.url), "utf8");
const lum = hex => {
  const digits = hex.replace("#", "");
  const c = (digits.length === 3 ? digits.replace(/./g, "$&$&") : digits).match(/../g).map(x => parseInt(x, 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const vars = block => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3})(?![0-9A-Fa-f])/g)].map(m => [m[1], m[2]]));
const tokens = sel => { const text = sel.includes('data-accent="indigo"') ? indigo : css; const i = Math.max(text.indexOf(sel + "{"), text.indexOf(sel + " {")); assert.ok(i >= 0, `missing ${sel}`); return vars(text.slice(i, text.indexOf("}", i))); };
// Phase 13A: "good news" is the accent (it was green), so --ok and --ok-soft point at --accent and --accent-soft
const withOk = t => ({ ...t, ok: t.ok || t.accent, "ok-soft": t["ok-soft"] || t["accent-soft"] });
const base = { light: withOk(tokens(":root")), dark: withOk(tokens(':root[data-theme="dark"]')) };

for (const { key, label } of ACCENTS) {
  test(`${label}: readable in light and dark mode`, () => {
    const modes = { light: tokens(`:root[data-accent="${key}"]`), dark: tokens(`:root[data-theme="dark"][data-accent="${key}"]`) };
    for (const [mode, t] of Object.entries(modes)) {
      const b = base[mode];
      for (const [what, bg] of [["page background", b.bg], ["cards", b.surface], ["soft accent fills", t["accent-soft"]]])
        assert.ok(ratio(t.accent, bg) >= 4.5, `${label} ${mode}: accent text on ${what} is ${ratio(t.accent, bg).toFixed(2)}:1`);
      assert.ok(ratio(t["on-accent"], t.accent) >= 4.5, `${label} ${mode}: text on accent buttons is ${ratio(t["on-accent"], t.accent).toFixed(2)}:1`);
      assert.ok(ratio(t["on-accent"], t["accent-hover"]) >= 4.5, `${label} ${mode}: text on pressed buttons`);
    }
  });
}

test("eleven named accents, Indigo for everyone by default (Phase 13A); Mint is still a choice", () => {
  assert.deepEqual(ACCENTS.map(a => a.key), ["indigo", "mint", "emerald", "teal", "ocean", "sky", "lavender", "purple", "rose", "coral", "amber"]);
  assert.equal(DEFAULT_ACCENT, "indigo");
  assert.equal(NEW_USER_ACCENT, "indigo");
});

test("accents never touch member, status or chart colours", () => {
  const blocks = [...css.matchAll(/\[data-accent="\w+"\]\{([^}]*)\}/g)].map(m => m[1]);
  assert.ok(blocks.length >= 18);
  for (const b of blocks) {
    const k = Object.keys(vars(b)).sort();
    // either the accent itself, or (Phase 7C redesign) its light version for the dark hero cards
    assert.ok(JSON.stringify(k) === JSON.stringify(["accent", "accent-hover", "accent-soft", "on-accent"]) || JSON.stringify(k) === JSON.stringify(["acc-d", "on-acc-d"]), k.join(","));
  }
});

test("legacy dark hero card tokens remain readable", () => {
  const block = sel => { const i = css.indexOf(sel); assert.ok(i >= 0, `missing ${sel}`); return vars(css.slice(i, css.indexOf("}", css.indexOf("{", i)))); };
  for (const mode of ["light", "dark"]) {
    const hero = base[mode].hero, h = block(":is(.b-income, .nw-hero, .sp-sum, .gl-sum, .iv-hero, .pg-hero).card{");
    h.ok = h.ok || css.match(/:root\{ --acc-d:(#[0-9A-Fa-f]{6})/)[1]; // good news on the hero card: the accent's light version
    for (const k of ["ink", "muted", "ok", "warn", "bad", "c-blue", "c-gold", "c-coral", "c-rose", "c-slate", "c-teal", "c-purple", "c-green", "joint", "invest"])
      assert.ok(ratio(h[k], hero) >= 4.5, `${mode}: ${k} on the hero card is ${ratio(h[k], hero).toFixed(2)}:1`);
    assert.ok(ratio(h.muted, h["surface-2"]) >= 4.5, `${mode}: muted text on a hero tile`);
  }
  // each accent's light version on the hero card, and text on it
  const accD = [...css.matchAll(/--acc-d:(#[0-9A-Fa-f]{6}); --on-acc-d:(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]);
  assert.ok(accD.length >= 7);
  for (const hero of [base.light.hero, base.dark.hero]) for (const [a, on] of accD) {
    assert.ok(ratio(a, hero) >= 4.5, `accent ${a} on the hero card is ${ratio(a, hero).toFixed(2)}:1`);
    assert.ok(ratio(on, a) >= 4.5, `text on ${a} buttons`);
  }
});

test("Indigo setup surfaces keep text, status and all accents readable in both themes", () => {
  const light = vars(indigo.slice(indigo.indexOf("{"), indigo.indexOf("}")));
  const darkStart = indigo.indexOf("--ind-dark-canvas");
  const dark = vars(indigo.slice(darkStart, indigo.indexOf("}", darkStart)));
  // Phase 13A: "good" is the accent; check it with Indigo's own accent in each theme
  light["ind-good"] = light["ind-good"] || tokens(':root[data-accent="indigo"]').accent;
  dark["ind-dark-good"] = dark["ind-dark-good"] || tokens(':root[data-theme="dark"][data-accent="indigo"]').accent;
  for (const [mode, palette, prefix] of [["light", light, "ind-"], ["dark", dark, "ind-dark-"]]) {
    const backgrounds = ["canvas", "surface", "soft"].map(k => palette[prefix + k]);
    const foregrounds = ["ink", "muted", "warn", "good"].map(k => palette[prefix + k]);
    for (const colour of foregrounds)
      for (const bg of backgrounds)
        assert.ok(ratio(colour, bg) >= 4.5, `${mode}: ${colour} on ${bg} is ${ratio(colour, bg).toFixed(2)}:1`);
    for (const { key, label } of ACCENTS) {
      const scope = mode === "dark" ? ':root[data-theme="dark"]' : ":root";
      const t = tokens(`${scope}[data-accent="${key}"]`);
      for (const bg of backgrounds)
        assert.ok(ratio(t.accent, bg) >= 4.5, `${label} ${mode}: accent on ${bg} is ${ratio(t.accent, bg).toFixed(2)}:1`);
      assert.ok(ratio(t["on-accent"], t.accent) >= 4.5, `${label} ${mode}: text on the accent button`);
    }
  }
});

test("status and people's colours are readable too (phase 6 audit: warning chips and the gold person colour)", () => {
  for (const [mode, b] of Object.entries(base)) {
    assert.ok(ratio(b.warn, b["warn-soft"]) >= 4.5, `${mode}: warning text on its chip is ${ratio(b.warn, b["warn-soft"]).toFixed(2)}:1`);
    assert.ok(ratio(b.bad, b["bad-soft"]) >= 4.5, `${mode}: problem text on its chip is ${ratio(b.bad, b["bad-soft"]).toFixed(2)}:1`);
    assert.ok(ratio(b.ok, b["ok-soft"]) >= 4.5, `${mode}: good-news text on its chip is ${ratio(b.ok, b["ok-soft"]).toFixed(2)}:1`);
    for (const c of ["blue", "gold", "coral", "rose", "slate"]) {
      assert.ok(ratio(b[`c-${c}`], b.surface) >= 4.5, `${mode}: ${c} person colour on cards is ${ratio(b[`c-${c}`], b.surface).toFixed(2)}:1`);
      assert.ok(ratio(b[`c-${c}`], b[`c-${c}-tint`]) >= 4.5, `${mode}: ${c} on its tint is ${ratio(b[`c-${c}`], b[`c-${c}-tint`]).toFixed(2)}:1`);
    }
  }
});
