/* Phase 14B: small shared drawing primitives for the 14A.1 pages (adopted by Budget, Home and Goals in 14C–14E).
   Pure functions that return HTML strings. No framework, no state; styles live in css/indigo.css (.mx-*).

   - bar():   the proportional allocation bar. Each segment's width is exactly its share of the total.
              Small segments are never widened to make them easier to tap; instead hitIndex() gives taps a
              minimum target around them, and every segment is also a row in the list (the list is the legend)
              and a keyboard stop, so a tiny share is always selectable.
   - ring():  a ring progress (Home payday plan, goals). Shows a real gap for whatever is unplanned.
   - pct():   rounding for labels that never shows 100% before something is actually complete. */
import { esc } from "./dom.js";

const num = v => (Number.isFinite(+v) && +v > 0 ? +v : 0);

/** Exact percentage widths for each value, out of `total` (defaults to the sum). Never padded, never rounded. */
export function widths(values, total) {
  const v = values.map(num), t = total > 0 ? total : v.reduce((a, b) => a + b, 0);
  return t > 0 ? v.map(x => (x / t) * 100) : v.map(() => 0);
}

/**
 * Which segment a tap at `x` (0–100, % of the bar's width) selects. A tap inside a segment picks it.
 * A tap within `minHit`% of a segment narrower than `minHit` picks that small segment, nearest centre wins,
 * so slivers are selectable without drawing them any bigger. Returns -1 for the open (unplanned) part.
 */
export function hitIndex(w, x, minHit = 0) {
  let start = 0; const spans = w.map(width => { const s = { a: start, b: start + width, c: start + width / 2, w: width }; start += width; return s; });
  if (minHit > 0) {
    let best = -1, d = Infinity;
    spans.forEach((s, i) => { if (s.w > 0 && s.w < minHit && Math.abs(x - s.c) <= minHit / 2 && Math.abs(x - s.c) < d) { best = i; d = Math.abs(x - s.c); } });
    if (best >= 0) return best;
  }
  return spans.findIndex(s => s.w > 0 && x >= s.a && x < s.b);
}

/**
 * The proportional bar. segs: [{ id, label, value, color }]. `total` is the pay being split; whatever is
 * left over is drawn as an open, hatched remainder (not a colour). `selected` dims the others.
 */
export function bar(segs, { total, selected = null, label = "Where the pay goes", height } = {}) {
  const sum = segs.reduce((a, s) => a + num(s.value), 0), t = Math.max(total > 0 ? total : sum, sum);
  const w = widths(segs.map(s => s.value), t), open = t > 0 ? Math.max(0, 100 - w.reduce((a, b) => a + b, 0)) : 0;
  const cells = segs.map((s, i) => num(s.value) > 0 ? `<button type="button" class="mx-seg" data-seg="${esc(s.id)}" style="width:${w[i]}%;--c:${esc(s.color)}" aria-pressed="${selected === s.id}" aria-label="${esc(s.label)}"></button>` : "").join("");
  const rest = open > 0.0001 ? `<span class="mx-seg mx-open" style="width:${open}%" aria-hidden="true"></span>` : "";
  return `<div class="mx-bar${selected != null ? " has-sel" : ""}" role="group" aria-label="${esc(label)}"${height ? ` style="--mx-bar-h:${+height}px"` : ""}>${cells}${rest}</div>`;
}

/** Ring progress: `parts` are [{ value, color }] out of `total`; the rest of the ring stays empty (a visible gap). */
export function ring(parts, total, { size = 216, stroke = 12, track = "var(--mx-track)", center = "", label = "" } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, t = total > 0 ? total : 0; let at = 0;
  const arcs = t ? parts.filter(p => num(p.value) > 0).map(p => {
    const len = Math.min(num(p.value) / t, Math.max(0, 1 - at)) * c, off = -at * c; at += len / c;
    return `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${esc(p.color)}" stroke-width="${stroke}" stroke-dasharray="${len} ${c}" stroke-dashoffset="${off}"/>`;
  }).join("") : "";
  return `<div class="mx-ring" style="width:${size}px;height:${size}px"${label ? ` role="img" aria-label="${esc(label)}"` : ""}><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>${arcs}</svg><div class="mx-ring-c">${center}</div></div>`;
}

/** Whole-number percent for labels: 99.6% stays "99%" until it's really 100%; anything above 0 shows at least 1%. */
export function pct(part, whole) {
  if (!(whole > 0) || !(part > 0)) return 0;
  const p = (part / whole) * 100;
  return p >= 100 ? 100 : Math.max(1, Math.min(99, Math.floor(p)));
}
