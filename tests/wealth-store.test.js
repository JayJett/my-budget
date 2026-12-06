/* Phase 13C.3: format 5 through the app's save path (js/sync/store.js), against an in-memory database
   that applies the same rules as the deployed 13C.2 guard: refuse an app whose format is older than the
   budget's, refuse any save that lowers the format or writes one the app doesn't know. */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../js/sync/store.js";
import { VERSION, toStored, fromStored, formatOf } from "../js/model/schema.js";
import { applyOps } from "../js/sync/ops.js";
import { HOUSEHOLDS } from "./wealth-fixtures.js";

class MemoryStorage { getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; } setItem(k, v) { this[k] = String(v); } removeItem(k) { delete this[k]; } }
let net;
beforeEach(() => {
  net = { onLine: true };
  Object.defineProperty(globalThis, "navigator", { value: net, configurable: true });
  globalThis.window = new EventTarget();
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = new MemoryStorage();
});

const V4 = () => { const s = toStored(HOUSEHOLDS.savingsKiwi()); s.nw.accounts.s1.bankRef = "kept"; s.extra = { kept: true }; return s; };
const HOME = { id: "h1", name: "Our home", type: "Property", kind: "home", est: true, balance: 700000, owner: null, pos: 9 };

function fixture(state = V4()) {
  const db = { state: structuredClone(state), seq: 1 }, writes = [];
  let live = null;
  const fmt = s => formatOf(s) ?? 4;
  const sb = {
    auth: { async getSession() { return { data: { session: { user: { id: "u1" }, access_token: "t" } } }; } },
    from() { return query(() => ({ data: structuredClone({ ...db, household_id: "h" }) })); },
    rpc(_n, args) {
      return query(async () => {
        if (net.onLine === false) return { data: null, error: { message: "Failed to fetch" } };
        const app = args.p_format ?? 4, next = applyOps(db.state, args.p_ops);
        const refuse = (hint, message) => { writes.push({ ...structuredClone(args), refused: hint }); return { data: null, error: { message, hint, code: "P0001" } }; };
        if (fmt(db.state) > app) return refuse("mb_newer_format", "This budget was saved by a newer version of Moni Money.");
        if (fmt(next) < fmt(db.state)) return refuse("mb_older_format", "That save would put the budget in an older format");
        if (fmt(next) > app) return refuse("mb_unknown_format", "Unknown format");
        writes.push(structuredClone(args));
        db.state = next; db.seq++;
        return { data: { ...structuredClone(db), updated_by: "u1", updated_at: "now" } };
      });
    },
    channel() { const ch = { on(_a, _b, fn) { live = fn; return ch; }, subscribe(cb) { cb("SUBSCRIBED"); return ch; } }; return ch; },
    removeChannel() {},
  };
  function query(run) { return { select() { return this; }, eq() { return this; }, maybeSingle() { return this; }, setHeader() { return this; }, abortSignal() { return this; }, then(ok, bad) { return Promise.resolve().then(run).then(ok, bad); } }; }
  function open() {
    const seen = { updates: [], outdated: [] };
    const store = createStore({ sb, userId: "u1", householdId: "h", canWrite: true, isCurrent: () => true,
      setState: s => seen.updates.push(s), onStatus: () => {}, onRemote: () => {}, onOutdated: o => seen.outdated.push(o) });
    return { store, ...seen };
  }
  /** Someone else saves with the given ops and app format (as the database would apply it). */
  function other(ops, format = VERSION) {
    const app = format, next = applyOps(db.state, ops);
    if (fmt(db.state) > app || fmt(next) < fmt(db.state)) return false;
    db.state = next; db.seq++;
    return { household_id: "h", state: structuredClone(db.state), seq: db.seq, updated_by: "u2", updated_at: "now" };
  }
  return { db, writes, open, other, push: row => live && live({ new: row }) };
}
const sent = f => f.writes.filter(w => !w.refused);

test("adding the first property sends ONE save with the account and format 5 together", async () => {
  const f = fixture(), a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.upgraded, false, "a format-4 budget isn't 'upgraded' just by opening it in this app");
  assert.equal(loaded.repaired, false);
  const S = loaded.state; S.nw.accounts.push(structuredClone(HOME));
  a.store.schedule(S); await a.store.flushNow();
  assert.equal(sent(f).length, 1);
  assert.deepEqual(sent(f)[0].p_ops.map(o => o.path.join(".")).sort(), ["nw.accounts.h1", "version"]);
  assert.equal(sent(f)[0].p_format, 5);
  assert.equal(f.db.state.version, 5); assert.equal(f.db.state.nw.accounts.s1.bankRef, "kept"); assert.deepEqual(f.db.state.extra, { kept: true });
});

test("opening a format-4 budget sends nothing; ordinary edits stay format 4", async () => {
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  await a.store.flushNow();
  assert.deepEqual(f.writes, []);
  state.nw.accounts.find(x => x.id === "s1").balance = 9;
  a.store.schedule(state); await a.store.flushNow();
  assert.deepEqual(sent(f)[0].p_ops, [{ op: "set", path: ["nw", "accounts", "s1", "balance"], value: 9 }]);
  assert.equal(f.db.state.version, 4);
});

test("after the upgrade, deleting the property never sends a lower format", async () => {
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  state.nw.accounts.push(structuredClone(HOME)); a.store.schedule(state); await a.store.flushNow();
  state.nw.accounts = state.nw.accounts.filter(x => x.id !== "h1"); a.store.schedule(state); await a.store.flushNow();
  assert.ok(sent(f).every(w => !w.p_ops.some(o => o.path[0] === "version" && o.value < 5)));
  assert.equal(f.db.state.version, 5); assert.equal(f.db.state.nw.accounts.h1, undefined);
  assert.equal(f.writes.filter(w => w.refused).length, 0);
});

test("concurrent: another 13C.3 app adds a home while this one edits savings: both survive, format 5", async () => {
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  const row = f.other([{ op: "set", path: ["nw", "accounts", "h1"], value: HOME }, { op: "set", path: ["version"], value: 5 }]);
  a.store.subscribe(() => {});
  state.nw.accounts.find(x => x.id === "s1").balance = 4321; a.store.schedule(state); await a.store.flushNow();
  f.push(row);
  assert.equal(f.db.state.version, 5); assert.equal(f.db.state.nw.accounts.h1.balance, 700000); assert.equal(f.db.state.nw.accounts.s1.balance, 4321);
  assert.equal(f.writes.filter(w => w.refused).length, 0);
});

test("stale clients: an older app's save to the upgraded budget is refused and changes nothing", async () => {
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  state.nw.accounts.push(structuredClone(HOME)); a.store.schedule(state); await a.store.flushNow();
  const before = structuredClone(f.db.state);
  assert.equal(f.other([{ op: "set", path: ["note"], value: "13C.2 tab" }], 4), false);
  assert.equal(f.other([{ op: "replace", value: { ...V4(), note: "old whole-budget save" } }], 4), false);
  assert.deepEqual(f.db.state, before);
});

test("a queued offline edit from a format-4 draft replays onto the format-5 budget without losing the home", async () => {
  const f = fixture();
  const base = V4(), local = structuredClone(base); local.note = "typed offline in the old app";
  localStorage.setItem("mb-draft-v2-u1:h:old", JSON.stringify({ base, seq: 1, local, replaceReason: null, format: 4 }));
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  f.other([{ op: "set", path: ["nw", "accounts", "h1"], value: HOME }, { op: "set", path: ["version"], value: 5 }]);
  const a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.resumed, true); assert.equal(loaded.held, false);
  await a.store.flushNow();
  assert.deepEqual(sent(f).at(-1).p_ops, [{ op: "set", path: ["note"], value: "typed offline in the old app" }]);
  assert.equal(f.db.state.version, 5); assert.equal(f.db.state.nw.accounts.h1.balance, 700000);
});

test("a whole-budget save queued in format 4 is held (never sent) once the budget is format 5", async () => {
  const f = fixture();
  const draft = JSON.stringify({ base: V4(), seq: 1, local: { ...V4(), note: "imported offline" }, replaceReason: { reason: "Imported a file" }, format: 4 });
  localStorage.setItem("mb-draft-v2-u1:h:old", draft);
  sessionStorage.setItem("mb-draft-v2-u1:h", JSON.stringify("mb-draft-v2-u1:h:old"));
  f.other([{ op: "set", path: ["nw", "accounts", "h1"], value: HOME }, { op: "set", path: ["version"], value: 5 }]);
  const a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.held, true);
  await a.store.flushNow();
  assert.deepEqual(f.writes, []);
  assert.equal(localStorage.getItem("mb-draft-v2-u1:h:old"), draft, "kept on this device exactly as it was");
  assert.ok(f.db.state.nw.accounts.h1);
});

test("adding a home offline: kept as a format-5 draft, then sent as one save when back online", async () => {
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  net.onLine = false;
  state.nw.accounts.push(structuredClone(HOME)); a.store.schedule(state); await a.store.flushNow();
  const key = Object.keys(localStorage).find(k => k.startsWith("mb-draft-v2-u1:h"));
  const d = JSON.parse(localStorage.getItem(key));
  assert.equal(d.format, 5); assert.equal(d.local.version, 5); assert.equal(d.local.nw.accounts.h1.balance, 700000);
  assert.equal(f.db.state.version, 4, "nothing reached the database");
  net.onLine = true;
  await a.store.flushNow();
  assert.equal(f.db.state.version, 5); assert.equal(f.db.state.nw.accounts.h1.balance, 700000);
  assert.deepEqual(sent(f).at(-1).p_ops.map(o => o.path.join(".")).sort(), ["nw.accounts.h1", "version"]);
});

test("a format-4 document holding format-5 data (left by an undo outside the app) is re-marked 5 with one small save", async () => {
  const odd = toStored(HOUSEHOLDS.homeowner()); odd.version = 4;
  const f = fixture(odd), a = f.open(), loaded = await a.store.load();
  assert.equal(loaded.repaired, true); assert.equal(loaded.upgraded, false);
  a.store.schedule(); await a.store.flushNow();
  assert.deepEqual(sent(f)[0].p_ops, [{ op: "set", path: ["version"], value: 5 }]);
  assert.equal(f.db.state.nw.accounts.h1.balance, 715000);
});

test("a live update in format 5 is taken in place (no conversion, no whole-budget save)", async () => {
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  a.store.subscribe(() => {});
  const row = f.other([{ op: "set", path: ["nw", "accounts", "h1"], value: HOME }, { op: "set", path: ["version"], value: 5 }]);
  f.push(row);
  assert.equal(a.updates.at(-1).nw.accounts.find(x => x.id === "h1").balance, 700000);
  assert.equal(a.updates.at(-1).version, 5);
  await a.store.flushNow();
  assert.deepEqual(f.writes, [], "nothing to send");
  assert.equal(state.version, 4, "(the old picture is simply replaced)");
});

test("import: a format-4 backup into a format-5 budget is saved as 5 (never lowered), keeping what the file holds", async () => {
  const { migrate } = await import("../js/model/migrate.js");
  const { formatFor } = await import("../js/model/schema.js");
  const f = fixture(), a = f.open(), { state } = await a.store.load();
  state.nw.accounts.push(structuredClone(HOME)); a.store.schedule(state); await a.store.flushNow();
  const next = migrate(V4()); next.version = Math.max(formatFor(next), formatFor(fromStored(f.db.state))); // exactly what exports.js does
  a.store.replaceNext("Imported a file"); a.store.schedule(next); await a.store.flushNow();
  assert.equal(f.writes.filter(w => w.refused).length, 0);
  assert.equal(f.db.state.version, 5); assert.equal(f.db.state.nw.accounts.h1, undefined, "the file's contents replaced the budget");
});
