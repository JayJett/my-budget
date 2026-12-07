/* Contrast check for the Phase 14A.1 tokens (text 4.5:1, large figures and chart marks 3:1). */
const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const C = [
  ["light", "text ink-2 on canvas", "#555B72", "#F7F7FA", 4.5], ["light", "text ink-3 on canvas", "#6B7088", "#F7F7FA", 4.5], ["light", "brand link on canvas", "#2F37A8", "#F7F7FA", 4.5],
  ["light", "warn text on warn panel", "#9A4E00", "#FFF2E2", 4.5], ["light", "spare (good) on canvas", "#13704F", "#F7F7FA", 4.5],
  ["light", "bar Joint 1 vs canvas", "#252D8F", "#F7F7FA", 3], ["light", "bar Joint 2", "#3F49C4", "#F7F7FA", 3], ["light", "bar Joint 3", "#6670DC", "#F7F7FA", 3], ["light", "bar Joint 4", "#7C84E4", "#F7F7FA", 3],
  ["light", "bar Aroha 1", "#0D6B60", "#F7F7FA", 3], ["light", "bar Aroha 2", "#1A9585", "#F7F7FA", 3], ["light", "bar Sam 1", "#A3402A", "#F7F7FA", 3], ["light", "bar Sam 2", "#D4623E", "#F7F7FA", 3],
  ["light", "featured % on pastel (lightest stop)", "#3B2A9E", "#FFDCE6", 3], ["light", "EF % on pastel", "#8A4B00", "#FFE0C4", 3], ["light", "House ring on pastel", "#2F3FA8", "#DCEBFF", 3],
  ["light", "Camera ring on pastel", "#0D6B60", "#D5F3E6", 3], ["light", "Bike % on pastel", "#A3402A", "#FFE0D3", 3], ["light", "ink-2 caption on lightest pastel", "#555B72", "#FFDCE6", 4.5],
  ["dark", "text ink-3 on canvas", "#9599B0", "#0C0E1A", 4.5], ["dark", "warn on warn panel", "#F4B866", "#2E2312", 4.5], ["dark", "bar Joint 4", "#5E66D8", "#0C0E1A", 3],
  ["dark", "bar Aroha 2", "#2FA593", "#0C0E1A", 3], ["dark", "bar Sam 2", "#E07452", "#0C0E1A", 3], ["dark", "featured % on gradient", "#CFC4FF", "#45233F", 3], ["dark", "EF % on tile", "#FFD48A", "#3C2618", 3],
];
console.log("| Theme | Pair | Ratio | Needs | Result |\n|---|---|---|---|---|\n" + C.map(([t, n, f, b, need]) => { const r = cr(f, b); return `| ${t} | ${n} | ${r.toFixed(2)} | ${need} | ${r >= need ? "pass" : "FAIL"} |`; }).join("\n"));
