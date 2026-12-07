/* WCAG contrast check for the proposed tokens. Text needs 4.5:1 (large 3:1); chart marks need 3:1 against the card. */
const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const T = {
  light: { surface: "#FFFFFF", canvas: "#F2F3FA", text: { ink: "#131A33", "ink-2": "#47516D", "ink-3": "#636D89", brand: "#414CC5", "brand-ink": "#2F38A6", good: "#13704F", warn: "#9A5600", bad: "#B9362A" }, marks: { bills: "#4650D0", safety: "#B97400", goals: "#D8478A", invest: "#8F5FE0", aroha: "#13887A", sam: "#CF5A37", unassigned: "#B9BFD3" } },
  dark: { surface: "#171B33", canvas: "#0D1022", text: { ink: "#EEF0FA", "ink-2": "#B9BFD8", "ink-3": "#959CB8", brand: "#8C95FF", "brand-ink": "#A9B0FF", good: "#4CC79A", warn: "#F2B457", bad: "#FF8A7A" }, marks: { bills: "#7C86FF", safety: "#F2B252", goals: "#F27AB0", invest: "#B48CF7", aroha: "#3CC0AA", sam: "#F2875F", unassigned: "#4A5175" } },
};
let out = "| Theme | Token | On card | On canvas | Needs | Result |\n|---|---|---|---|---|---|\n";
for (const [th, t] of Object.entries(T)) {
  for (const [k, v] of Object.entries(t.text)) { const a = cr(v, t.surface), b = cr(v, t.canvas); out += `| ${th} | text ${k} ${v} | ${a.toFixed(2)} | ${b.toFixed(2)} | 4.5 | ${Math.min(a, b) >= 4.5 ? "pass" : "FAIL"} |\n`; }
  for (const [k, v] of Object.entries(t.marks)) { const a = cr(v, t.surface); out += `| ${th} | mark ${k} ${v} | ${a.toFixed(2)} | – | 3.0 | ${a >= 3 ? "pass" : k === "unassigned" ? "hatched + outlined, label always shown" : "FAIL"} |\n`; }
}
const hero = cr("#FFFFFF", "#5847CC"); out += `| light | white text on hero gradient mid #5847CC | ${hero.toFixed(2)} | – | 4.5 | ${hero >= 4.5 ? "pass" : "FAIL"} |\n`;
for (const [n, bg, fg] of [["white on hero end #8656D3", "#8656D3", "#FFFFFF"], ["good on good-soft", "#DDF3EA", "#13704F"], ["warn on warn-soft", "#FDEFD9", "#9A5600"], ["bad on bad-soft", "#FBE3E0", "#B9362A"], ["brand-ink on brand-soft", "#E7E9FF", "#2F38A6"], ["white on featured-goal pink #C2367A", "#C2367A", "#FFFFFF"], ["white on featured-goal violet #9B4FD8", "#9B4FD8", "#FFFFFF"]]) { const c = cr(fg, bg); out += `| light | ${n} | ${c.toFixed(2)} | – | 4.5 | ${c >= 4.5 ? "pass" : c >= 3 ? "large/bold text only" : "FAIL"} |\n`; }
console.log(out);
