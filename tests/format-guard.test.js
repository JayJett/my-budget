/* Phase 13C.2: an app never reads, converts or saves over a budget saved in a newer format,
   and never discards fields it doesn't know about. Deterministic: an in-memory pretend database. */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createStore, CACHE_PREFIX } from "../js/sync/store.js";
import { VERSION, FORMAT_BASE, blankBudget, toStored, fromStored, normalise, formatOf, isNewerFormat, isNewerFormatError, NewerFormatError } from "../js/model/schema.js";
import { migrate } from "../js/model/migrate.js";
import { applyOps, diff } from "../js/sync/ops.js";
import { trendPoints } from "../js/model/snapshots.js";
import { RICH_V3 } from "./fixtures.js";

class MemoryStorage {
  getItem(key) { return Object.prototype.hasOwnProperty.call(this, key) ? this[key] : null; }
  setItem(key, value) { this[key] = String(value); }
  removeItem(key) { delete this[key]; }
}
const keys = s => Object.keys(s);

let net;
beforeEach(() => {
  net = { onLine: true };
  Object.defineProperty(globalThis, "navigator", { value: net, configurable: true });
  globalThis.window = new EventTarget();
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = new MemoryStorage();
});

const BASE4 = (() => {
  const s = toStored({ ...blankBudget({ name: "Ana", mode: "solo" }), note: "start" });
  // fields this app doesn't use, at every level: they must survive every save
  s.extraTop = { kept: [1, 2, 3] };
  const pid = Object.keys(s.people)[0];
  s.people[pid].nickname = "A";
  s.accounts.js.bankRef = "kept";
  s.nw.accounts = { n1: { id: "n1", name: "Everyday", type: "Operating", balance: 1200, pos: 1, institution: "Kiwi Bank" } };
  s.nw.policy = { kept: true };
  return s;
})();
const V4 = () => structuredClone(BASE4);
const V5 = () => ({ ...V4(), version: VERSION + 1, nw: { reviewed: "", accounts: { h1: { id: "h1", name: "House", type: "Property", balance: 650000, pos: 1 } } }, assets: { kept: true } });

/** A pretend database. server: "guarded" (with the 13C.2 migration) or "legacy" (production today). */
function fixture({ server = "guarded", state = V4() } = {}) {
  const db = { state: structuredClone(state), seq: 1 };
  const writes = [], reads = [];
  let gate = null, live = null;
  const fmt = s => { const v = formatOf(s); return v === null ? null : Number.isNaN(v) ? Infinity : v; };
  const sb = {
    auth: { async getSession() { return { data: { session: { user: { id: "u1" }, access_token: "t" } } }; } },
    from() { const b = query(() => { reads.push(1); return { data: structuredClone({ ...db, household_id: "h" }) }; }); return b; },
    rpc(_name, args) {
      return query(async () => {
        if (net.onLine === false) return { data: null, error: { message: "Failed to fetch" } };
        if (server === "legacy" && args.p_format !== undefined) {
          writes.push({ ...structuredClone(args), refused: "PGRST202" });
          return { data: null, error: { code: "PGRST202", message: "Could not find the function public.apply_budget_ops(p_format, p_household, p_ops) in the schema cache" } };
        }
        if (gate) { const g = gate; gate = null; g.started(); await g.wait; }
        if (server === "guarded" && fmt(db.state) > (args.p_format ?? 4)) {
          writes.push({ ...structuredClone(args), refused: "newer" });
          return { data: null, error: { message: "This budget was saved by a newer version of Moni Money.", hint: "mb_newer_format", code: "P0001" } };
        }
        writes.push(structuredClone(args));
        db.state = applyOps(db.state, args.p_ops); db.seq++;
        return { data: { ...structuredClone(db), updated_by: "u1", updated_at: "now" } };
      });
    },
    channel() { const ch = { on(_a, _b, fn) { live = fn; return ch; }, subscribe(cb) { ch.cb = cb; cb("SUBSCRIBED"); return ch; } }; sb.ch = ch; return ch; },
    removeChannel() {},
  };
  function query(run) {
    return { select() { return this; }, eq() { return this; }, maybeSingle() { return this; }, setHeader() { return this; }, abortSignal() { return this; },
      then(ok, bad) { return Promise.resolve().then(run).then(ok, bad); } };
  }
  function open({ canWrite = true } = {}) {
    const seen = { statuses: [], updates: [], outdated: [] };
    const store = createStore({ sb, userId: "u1", householdId: "h", canWrite, isCurrent: () => true,
      setState: s => seen.updates.push(s), onStatus: st => seen.statuses.push(st), onRemote: () => {}, onOutdated: o => seen.outdated.push(o) });
    return { store, ...seen };
  }
  return {
    db, writes, reads, sb, open,
    /** Someone else (with a newer app) saves the budget in the newer format. */
    upgradeElsewhere(next = V5()) { db.state = structuredClone(next); db.seq++; return { household_id: "h", state: structuredClone(db.state), seq: db.seq, updated_by: "u2", updated_at: "now" }; },
    push(row) { live({ new: row }); },
    hold() { let started, release; const s = new Promise(r => { started = r; }), wait = new Promise(r => { release = r; }); gate = { started, wait }; return { started: s, release }; },
  };
}
const sentOps = f => f.writes.filter(w => !w.refused);
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

/* ---------- the format rule ---------- */

test("formatOf / isNewerFormat: missing is older, numbers compare, anything unreadable counts as newer", () => {
  assert.equal(formatOf({}), null);
  assert.equal(formatOf(null), null);
  assert.equal(formatOf({ version: null }), null);
  assert.equal(formatOf({ version: 4 }), 4);
  assert.equal(formatOf({ version: " 4 " }), 4);
  for (const v of ["five", 4.5, -1, true, {}, [], ""]) assert.ok(Number.isNaN(formatOf({ version: v })), JSON.stringify(v));
  assert.equal(isNewerFormat({}), false);
  assert.equal(isNewerFormat({ version: 3 }), false);
  assert.equal(isNewerFormat({ version: VERSION }), false);
  assert.equal(isNewerFormat({ version: VERSION + 1 }), true);
  assert.equal(isNewerFormat({ version: "five" }), true);
  assert.equal(isNewerFormat(RICH_V3), false, "the old version 3 budgets still convert forwards");
});

test("a newer budget is never converted backwards: migrate, fromStored and normalise all refuse, and leave it untouched", () => {
  const doc = V5(), before = structuredClone(doc);
  for (const fn of [migrate, fromStored, normalise]) {
    assert.throws(() => fn(doc), e => e instanceof NewerFormatError && e.code === "newer-format" && e.found === VERSION + 1 && isNewerFormatError(e));
  }
  assert.deepEqual(doc, before);
  assert.throws(() => migrate({ ...V5(), people: Object.values(V5().people) }), NewerFormatError, "a newer backup file (array shape) too");
  assert.throws(() => migrate({ version: VERSION + 1, income: {} }), NewerFormatError, "never mistaken for a version 3 budget");
});

test("older and current budgets still open, and converting them keeps fields this app doesn't know", () => {
  assert.equal(migrate(RICH_V3).version, FORMAT_BASE); // (13C.3) converted budgets start at format 4: 5 only once they use something new
  const doc = V4(), s = migrate(doc), back = toStored(s);
  assert.deepEqual(back.extraTop, doc.extraTop);
  assert.equal(back.nw.policy.kept, true);
  assert.equal(back.nw.accounts.n1.institution, "Kiwi Bank");
  assert.equal(back.accounts.js.bankRef, "kept");
  assert.equal(Object.values(back.people)[0].nickname, "A");
  s.note = "edited";
  assert.deepEqual(diff(doc, toStored(s)), [{ op: "set", path: ["note"], value: "edited" }], "an edit sends only what changed");
});

test("snapshots saved in a newer format are left out of Progress rather than misread", () => {
  const old = { id: 1, month: "2026-10-01", taken_at: "2026-10-01", data: V4() };
  const newer = { id: 2, month: "2026-11-01", taken_at: "2026-11-01", data: V5() };
  const pts = trendPoints([old, newer], null);
  assert.deepEqual(pts.map(p => p.snap.id), [1]);
});

/* ---------- the store: loading ---------- */

test("opening a newer budget: nothing converted, cached, saved or shown; pending edits stay on the device untouched", async () => {
  const f = fixture({ state: V5() });
  localStorage.setItem("mb-draft-v2-u1:h:old", JSON.stringify({ base: V4(), seq: 1, local: { ...V4(), note: "offline edit" }, replaceReason: null }));
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  const deviceBefore = JSON.stringify(localStorage), dbBefore = structuredClone(f.db);
  const a = f.open();
  await assert.rejects(a.store.load(), e => isNewerFormatError(e) && e.found === VERSION + 1);
  assert.equal(a.store.isOutdated(), true);
  a.store.schedule(fromStored(V4()));
  assert.deepEqual(await a.store.flushNow(), { status: "outdated" });
  window.dispatchEvent(new Event("online"));
  await tick(20);
  assert.deepEqual(f.writes, []);
  assert.deepEqual(f.db, dbBefore);
  assert.deepEqual(a.updates, []);
  assert.equal(JSON.stringify(localStorage), deviceBefore, "the pending draft is byte-for-byte as it was, and no cache was written");
  assert.equal(localStorage.getItem(CACHE_PREFIX + "u1:h"), null);
});

test("offline, from an older copy cached on the device by a previous app: still refused, nothing sent on reconnect", async () => {
  const f = fixture({ state: V4() });
  localStorage.setItem(CACHE_PREFIX + "u1:h", JSON.stringify({ base: V5(), seq: 5 }));
  net.onLine = false;
  const a = f.open();
  await assert.rejects(a.store.load(), NewerFormatError);
  net.onLine = true;
  window.dispatchEvent(new Event("online"));
  await tick(20);
  assert.deepEqual(f.writes, []);
});

test("a viewer of a newer budget gets the same refusal", async () => {
  const f = fixture({ state: V5() });
  await assert.rejects(f.open({ canWrite: false }).store.load(), NewerFormatError);
  assert.deepEqual(f.writes, []);
});

/* ---------- the store: while open ---------- */

test("someone upgrades the budget while it's open here: stop at once, never queue, convert or save over it", async () => {
  for (const server of ["guarded", "legacy"]) {
    const f = fixture({ server }), a = f.open();
    const s = (await a.store.load()).state;
    a.store.subscribe(() => {});
    a.store.schedule({ ...s, note: "typed just before" }); // waiting out the 0.8s pause
    const row = f.upgradeElsewhere();
    f.push(row);
    assert.equal(a.store.isOutdated(), true, server);
    assert.equal(a.outdated.length, 1);
    assert.ok(a.statuses.includes("outdated"));
    await tick(1000);
    a.store.schedule({ ...s, note: "typed after" });
    assert.deepEqual(await a.store.flushNow(), { status: "outdated" });
    assert.deepEqual(f.writes, [], server + ": nothing sent");
    assert.deepEqual(f.db.state, V5(), server + ": the newer budget is exactly as saved");
    assert.deepEqual(a.updates, [], "the newer budget is never shown through this app's model");
    const kept = keys(localStorage).filter(k => k.startsWith("mb-draft-v2-u1:h:")).map(k => JSON.parse(localStorage.getItem(k)));
    assert.equal(kept.length, 1);
    assert.equal(kept[0].local.note, "typed just before", "the unsaved edit stays on this device; nothing later changes it");
    assert.equal(kept[0].format, VERSION, "and say which format they were made in");
    a.store.stop();
    globalThis.localStorage = new MemoryStorage(); globalThis.sessionStorage = new MemoryStorage();
  }
});

test("a save already on its way when the budget is upgraded: the database refuses it; nothing more is sent", async () => {
  const f = fixture({ server: "guarded" }), a = f.open();
  const s = (await a.store.load()).state;
  const held = f.hold();
  a.store.schedule({ ...s, note: "in flight" });
  const saving = a.store.flushNow();
  await held.started;
  a.store.schedule({ ...s, note: "in flight", viewAs: "month" }); // a second edit, queued behind it
  f.upgradeElsewhere();
  held.release();
  assert.equal((await saving).status, "outdated");
  await tick(1000);
  assert.deepEqual(sentOps(f), [], "the in-flight save was refused, and the queued one never sent");
  assert.equal(f.writes.filter(w => w.refused === "newer").length, 1);
  assert.deepEqual(f.db.state, V5());
  assert.equal(a.store.isOutdated(), true);
});

test("without the database change (production today) the in-flight save can still land: known limit, and nothing after it", async () => {
  const f = fixture({ server: "legacy" }), a = f.open();
  const s = (await a.store.load()).state;
  await a.store.flushNow();
  const held = f.hold();
  a.store.schedule({ ...s, note: "in flight" });
  const saving = a.store.flushNow();
  await held.started;
  a.store.schedule({ ...s, note: "in flight", viewAs: "month" });
  f.upgradeElsewhere();
  held.release();
  assert.equal((await saving).status, "outdated", "the reply shows the newer format, so it stops there");
  await tick(1000);
  const landed = sentOps(f);
  assert.equal(landed.length, 1, "only the one already sent");
  assert.deepEqual(landed[0].p_ops, [{ op: "set", path: ["note"], value: "in flight" }], "a field change, never a whole-budget save");
  assert.equal(f.db.state.version, VERSION + 1, "the budget keeps its newer format");
  assert.deepEqual(f.db.state.assets, { kept: true });
});

test("offline edits queued while someone upgraded the budget are not sent on reconnect (even without the database change)", async () => {
  const f = fixture({ server: "legacy" }), a = f.open();
  const s = (await a.store.load()).state;
  net.onLine = false;
  a.store.schedule({ ...s, note: "made offline" });
  await tick(900);
  assert.equal(f.writes.length, 0);
  f.upgradeElsewhere(); // missed: no live updates while offline
  net.onLine = true;
  window.dispatchEvent(new Event("online"));
  await tick(50);
  assert.deepEqual(f.writes, [], "it read the budget first and stopped");
  assert.equal(a.store.isOutdated(), true);
  assert.deepEqual(f.db.state, V5());
  const kept = keys(localStorage).filter(k => k.startsWith("mb-draft-v2-u1:h:")).map(k => JSON.parse(localStorage.getItem(k)));
  assert.equal(kept[0].local.note, "made offline");
});

test("after live updates drop, the next save reads the budget first", async () => {
  const f = fixture({ server: "legacy" }), a = f.open();
  const s = (await a.store.load()).state;
  a.store.subscribe(() => {});
  f.sb.ch.cb("CHANNEL_ERROR");
  f.upgradeElsewhere(); // missed while live updates were down
  a.store.schedule({ ...s, note: "after the drop" });
  assert.equal((await a.store.flushNow()).status, "outdated");
  assert.deepEqual(f.writes, []);
});

test("compatible saves while reading first still merge someone else's change and keep unknown fields", async () => {
  const f = fixture({ server: "legacy" }), a = f.open();
  const s = (await a.store.load()).state;
  net.onLine = false;
  a.store.schedule({ ...s, note: "mine" });
  await tick(900);
  f.db.state = applyOps(f.db.state, [{ op: "set", path: ["viewAs"], value: "month" }]); f.db.seq++;
  net.onLine = true;
  window.dispatchEvent(new Event("online"));
  await tick(1100);
  assert.equal(f.db.state.note, "mine");
  assert.equal(f.db.state.viewAs, "month", "their change survives");
  assert.deepEqual(f.db.state.extraTop, { kept: [1, 2, 3] });
  assert.equal(f.db.state.nw.accounts.n1.institution, "Kiwi Bank");
  assert.deepEqual(sentOps(f).at(-1).p_ops, [{ op: "set", path: ["note"], value: "mine" }]);
});

test("a payday change (commit) against a newer budget is refused before anything is sent", async () => {
  const f = fixture(), a = f.open();
  await a.store.load();
  f.upgradeElsewhere();
  await assert.rejects(a.store.commit([{ op: "set", path: ["note"], value: "x" }], () => true), NewerFormatError);
  await assert.rejects(a.store.commit([{ op: "set", path: ["note"], value: "x" }], () => true), NewerFormatError);
  assert.deepEqual(f.writes, []);
});

/* ---------- saving: p_format, and the fallback ---------- */

test("saves say which format they write; the database refuses an older app (guarded)", async () => {
  const f = fixture(), a = f.open();
  const s = (await a.store.load()).state;
  a.store.schedule({ ...s, note: "ok" });
  assert.equal((await a.store.flushNow()).status, "saved");
  assert.equal(f.writes[0].p_format, VERSION);
  f.db.state = V5(); // upgraded with no live update reaching this tab
  a.store.schedule({ ...s, note: "stale" });
  assert.equal((await a.store.flushNow()).status, "outdated");
  assert.deepEqual(f.db.state, V5());
});

test("before the database change, the first save finds out and resends the old way, once (nothing applied twice)", async () => {
  const f = fixture({ server: "legacy" }), a = f.open();
  const s = (await a.store.load()).state;
  a.store.schedule({ ...s, note: "one" });
  assert.equal((await a.store.flushNow()).status, "saved");
  a.store.schedule({ ...s, note: "two" });
  assert.equal((await a.store.flushNow()).status, "saved");
  assert.deepEqual(f.writes.map(w => [w.refused || "ok", "p_format" in w]), [["PGRST202", true], ["ok", false], ["ok", false]]);
  assert.equal(f.db.state.note, "two");
  assert.equal(f.db.seq, 3);
});

/* ---------- edits kept on the device from another format ---------- */

test("edits made in an older format are converted, and only the changed fields replayed", async () => {
  const f = fixture({ server: "legacy" });
  const base = V4(), local = applyOps(base, [{ op: "set", path: ["note"], value: "from the old app" }]);
  localStorage.setItem("mb-draft-v2-u1:h:old", JSON.stringify({ base, seq: 1, local, replaceReason: null, format: VERSION - 1 }));
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  f.db.state = applyOps(f.db.state, [{ op: "set", path: ["viewAs"], value: "month" }]);
  const a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.resumed, true);
  assert.equal(loaded.held, false);
  await a.store.flushNow();
  assert.deepEqual(sentOps(f).at(-1).p_ops, [{ op: "set", path: ["note"], value: "from the old app" }]);
  assert.equal(f.db.state.viewAs, "month");
});

test("a whole-budget save from another format is kept aside, never sent", async () => {
  const f = fixture();
  const draft = JSON.stringify({ base: V4(), seq: 1, local: { ...V4(), note: "replace me" }, replaceReason: { reason: "Imported a file" }, format: FORMAT_BASE - 1 }); // (13C.3) formats 4 and 5 are both current now
  localStorage.setItem("mb-draft-v2-u1:h:old", draft);
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  const a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.held, true);
  assert.equal(loaded.resumed, false);
  await a.store.flushNow();
  assert.deepEqual(f.writes, []);
  assert.equal(localStorage.getItem("mb-draft-v2-u1:h:old"), draft, "kept exactly as it was");
});

test("a draft from a newer app is kept aside too", async () => {
  const f = fixture();
  const draft = JSON.stringify({ base: V5(), seq: 1, local: { ...V5(), note: "newer" }, replaceReason: null, format: VERSION + 1 });
  localStorage.setItem("mb-draft-v2-u1:h:old", draft);
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  const loaded = await f.open().store.load();
  assert.equal(loaded.held, true);
  assert.deepEqual(f.writes, []);
  assert.equal(localStorage.getItem("mb-draft-v2-u1:h:old"), draft);
});

test("drafts from before 13C.2 (no format recorded) still resume as before", async () => {
  const f = fixture();
  localStorage.setItem("mb-draft-v2-u1:h:old", JSON.stringify({ base: V4(), seq: 1, local: { ...V4(), note: "pending" }, replaceReason: null }));
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  const a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.resumed, true);
  assert.equal((await a.store.flushNow()).status, "saved");
  assert.equal(f.db.state.note, "pending");
});

test("older budgets still upgrade forwards exactly as before", async () => {
  const f = fixture({ state: RICH_V3 }), a = f.open();
  const loaded = await a.store.load();
  assert.equal(loaded.upgraded, true);
  assert.equal((await a.store.flushNow()).status, "saved");
  assert.equal(f.db.state.version, FORMAT_BASE);
  assert.equal(sentOps(f)[0].p_ops[0].op, "replace");
});
