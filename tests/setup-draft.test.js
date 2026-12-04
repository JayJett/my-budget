/* Phase 13C.1: an unfinished setup on this device is only ever read back by the same person, for the
   same household, within 7 days; it holds only setup's own answers; it's gone after sign-out. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadDraft, saveDraft, clearDraft, purgeDrafts, draftKey, keepNames, takeNames, DRAFT_PREFIX } from "../js/sync/setup-draft.js";
import { newDraft } from "../js/model/setup.js";

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m,
  [Symbol.iterator]: null }; };
// Object.keys(storage) lists stored keys in browsers; mimic that with a proxy
const store = () => { const m = mem(); return new Proxy(m, { ownKeys: () => [...m._m.keys()], getOwnPropertyDescriptor: (_, k) => m._m.has(k) ? { enumerable: true, configurable: true, value: m._m.get(k) } : undefined }); };
const NOW = Date.UTC(2026, 11, 4, 1);
const draft = () => { const D = newDraft({ mode: "solo", me: "Sam" }); D.people[0].pay = 2400; D.stage = 3; return D; };

test("read back only for the same person and household", () => {
  const st = store();
  assert.equal(saveDraft("u1", "h1", draft(), { now: NOW, st }), true);
  assert.equal(loadDraft("u1", "h1", { now: NOW, st }).people[0].pay, 2400);
  assert.equal(loadDraft("u2", "h1", { now: NOW, st }), null);
  assert.equal(loadDraft("u1", "h2", { now: NOW, st }), null);
});
test("a record moved under someone else's key is refused and removed", () => {
  const st = store();
  saveDraft("u1", "h1", draft(), { now: NOW, st });
  st.setItem(draftKey("u2", "h1"), st.getItem(draftKey("u1", "h1")));
  assert.equal(loadDraft("u2", "h1", { now: NOW, st }), null);
  assert.equal(st.getItem(draftKey("u2", "h1")), null);
});
test("expires after 7 days; damaged or future-dated records are removed", () => {
  const st = store();
  saveDraft("u1", "h1", draft(), { now: NOW, st });
  assert.ok(loadDraft("u1", "h1", { now: NOW + 6.9 * 864e5, st }));
  assert.equal(loadDraft("u1", "h1", { now: NOW + 7 * 864e5, st }), null);
  assert.equal(st.getItem(draftKey("u1", "h1")), null);
  st.setItem(draftKey("u1", "h1"), "{not json"); assert.equal(loadDraft("u1", "h1", { now: NOW, st }), null);
  saveDraft("u1", "h1", draft(), { now: NOW + 864e5, st }); assert.equal(loadDraft("u1", "h1", { now: NOW, st }), null);
});
test("only setup's own answers are written (nothing else rides along)", () => {
  const st = store(), D = draft();
  Object.assign(D, { password: "hunter2", session: { access_token: "t" } });
  Object.assign(D.people[0], { email: "s@example.com" });
  D.accounts.push({ id: "a", name: "Everyday", type: "Operating", balance: 5, number: "12-3456-7890123-00", login: "sam" });
  saveDraft("u1", "h1", D, { now: NOW, st });
  const raw = st.getItem(draftKey("u1", "h1"));
  for (const bad of ["hunter2", "access_token", "s@example.com", "12-3456", "login"]) assert.ok(!raw.includes(bad), bad);
  assert.equal(loadDraft("u1", "h1", { now: NOW, st }).accounts[0].name, "Everyday");
});
test("too big: not kept", () => {
  const st = store(), D = draft();
  D.bills = Array.from({ length: 2000 }, (_, i) => ({ id: "b" + i, name: "x".repeat(40), amount: 1, period: "Month", type: "Fixed" }));
  assert.equal(saveDraft("u1", "h1", D, { now: NOW, st }), false);
});
test("cleared once saved; sign-out clears everyone's; sign-in clears everyone else's and stale ones", () => {
  const st = store(), ss = store();
  saveDraft("u1", "h1", draft(), { now: NOW, st }); clearDraft("u1", "h1", { st });
  assert.equal(loadDraft("u1", "h1", { now: NOW, st }), null);
  saveDraft("u1", "h1", draft(), { now: NOW, st }); saveDraft("u1", "h2", draft(), { now: NOW - 8 * 864e5, st }); saveDraft("u2", "h1", draft(), { now: NOW, st });
  st.setItem("mb-other", "keep");
  keepNames("u1", { mode: "solo", me: "Sam" }, { ss }); keepNames("u2", { mode: "solo", me: "Ana" }, { ss });
  purgeDrafts({ keepUser: "u1", now: NOW, st, ss });
  assert.deepEqual(Object.keys(st).filter(k => k.startsWith(DRAFT_PREFIX)), [draftKey("u1", "h1")]);
  assert.equal(st.getItem("mb-other"), "keep");
  assert.equal(takeNames("u2", { ss }), null);
  assert.equal(takeNames("u1", { ss }).me, "Sam");
  assert.equal(takeNames("u1", { ss }), null, "taken once");
  purgeDrafts({ st, ss });
  assert.deepEqual(Object.keys(st), ["mb-other"]);
});
test("no storage (private mode, blocked): nothing breaks, nothing kept", () => {
  assert.equal(saveDraft("u1", "h1", draft(), { st: null }), false);
  assert.equal(loadDraft("u1", "h1", { st: null }), null);
  const throwing = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
  assert.equal(saveDraft("u1", "h1", draft(), { st: throwing }), false);
  assert.equal(loadDraft("u1", "h1", { st: throwing }), null);
  purgeDrafts({ st: throwing, ss: throwing });
});
