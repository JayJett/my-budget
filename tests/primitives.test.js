/* Phase 14B: the shared drawing primitives keep the numbers honest. */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { widths, hitIndex, bar, ring, pct } from "../js/ui/primitives.js";

// Synthetic "Aroha & Sam" fortnight: 4,500 pay, 4,206 allocated, 294 unplanned.
const PAY = 4500;
const SEGS = [
  { id: "bills", label: "Bills", value: 1842, color: "var(--mx-j1)" },
  { id: "ef", label: "Emergency fund", value: 294, color: "var(--mx-j2)" },
  { id: "jg", label: "Joint goals", value: 405, color: "var(--mx-j3)" },
  { id: "inv", label: "Investing", value: 360, color: "var(--mx-j4)" },
  { id: "as", label: "Aroha spending", value: 504, color: "var(--mx-pa1)" },
  { id: "ag", label: "Aroha goals", value: 192, color: "var(--mx-pa2)" },
  { id: "ss", label: "Sam spending", value: 462, color: "var(--mx-pb1)" },
  { id: "sg", label: "Sam goals", value: 147, color: "var(--mx-pb2)" },
];

describe("proportional bar", () => {
  test("every width is exactly its share of pay, and the unplanned part is left open", () => {
    const w = widths(SEGS.map(s => s.value), PAY);
    SEGS.forEach((s, i) => assert.ok(Math.abs(w[i] - (s.value / PAY) * 100) < 1e-9, s.id));
    const html = bar(SEGS, { total: PAY });
    const drawn = [...html.matchAll(/width:([\d.]+)%/g)].map(m => +m[1]);
    assert.equal(drawn.length, SEGS.length + 1, "one open remainder");
    assert.ok(Math.abs(drawn.reduce((a, b) => a + b, 0) - 100) < 1e-9, "segments plus open part fill the bar exactly");
    assert.ok(Math.abs(drawn.at(-1) - (294 / PAY) * 100) < 1e-9, "open part = 294 unplanned");
    assert.match(html, /mx-open/);
  });
  test("a tiny segment is drawn at its real size, not padded", () => {
    const w = widths([4400, 10, 90], PAY);
    assert.ok(Math.abs(w[1] - (10 / PAY) * 100) < 1e-12);
    assert.match(bar([{ id: "a", label: "A", value: 4400, color: "x" }, { id: "t", label: "Tiny", value: 10, color: "y" }], { total: PAY }), new RegExp(`width:${(10 / PAY) * 100}%`));
  });
  test("over-allocated: the bar is scaled to what's allocated, so nothing is clipped", () => {
    const w = widths([3000, 2000], Math.max(PAY, 5000));
    assert.deepEqual(w, [60, 40]);
    assert.doesNotMatch(bar([{ id: "a", label: "A", value: 3000, color: "x" }, { id: "b", label: "B", value: 2000, color: "y" }], { total: PAY }), /mx-open/);
  });
  test("small segments are selectable by a tap near them without exaggerating them", () => {
    const w = widths([4300, 10, 90], PAY);            // 95.6%, 0.22%, 2%, then 2.2% unplanned
    const tinyCentre = w[0] + w[1] / 2;
    assert.equal(hitIndex(w, tinyCentre), 1, "a tap right on it");
    assert.equal(hitIndex(w, w[0] - 1.5), 0, "without tolerance a near-miss hits the big one");
    assert.equal(hitIndex(w, w[0] - 1.5, 6), 1, "with a 6% minimum target the near-miss reaches the sliver");
    assert.equal(hitIndex(w, 40, 6), 0, "far away taps are unaffected");
    assert.equal(hitIndex(w, 99.9, 6), -1, "the open remainder selects nothing");
  });
  test("selection is announced on the segment and dims the rest; labels are escaped", () => {
    const html = bar([{ id: "a", label: "Rent & <bills>", value: 1, color: "x" }], { total: 2, selected: "a" });
    assert.match(html, /has-sel/); assert.match(html, /aria-pressed="true"/); assert.match(html, /Rent &amp; &lt;bills&gt;/);
  });
  test("zero, blank and negative values draw nothing and never divide by zero", () => {
    assert.deepEqual(widths([0, null, -5], 0), [0, 0, 0]);
    assert.doesNotMatch(bar([{ id: "a", label: "A", value: 0, color: "x" }], { total: 0 }), /mx-seg/);
  });
});

describe("ring and percentages", () => {
  test("the ring leaves a visible gap for unplanned money", () => {
    const html = ring([{ value: 2232, color: "a" }], 2400, { size: 216, stroke: 12 });
    const c = 2 * Math.PI * 102, len = +html.match(/stroke-dasharray="([\d.]+) /)[1];
    assert.ok(Math.abs(len / c - 2232 / 2400) < 1e-9);
    assert.match(html, /width:216px/);
  });
  test("the ring never draws past a full circle", () => {
    const html = ring([{ value: 3, color: "a" }, { value: 3, color: "b" }], 4);
    const lens = [...html.matchAll(/stroke-dasharray="([\d.]+) ([\d.]+)"/g)].map(m => +m[1] / +m[2]);
    assert.ok(Math.abs(lens.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  });
  test("pct never says 100% early and never hides a real non-zero amount", () => {
    assert.equal(pct(995, 1000), 99); assert.equal(pct(1000, 1000), 100); assert.equal(pct(1, 10000), 1);
    assert.equal(pct(0, 100), 0); assert.equal(pct(5, 0), 0);
    assert.equal(pct(36550, 90200), 40);
  });
});
