/* Phase 13C.3: format 5 in the database. Throwaway Postgres only (see tests/sql/start-local-db.sh).
   First the database as production has it today (every migration up to and including the 13C.2 guard),
   then with the unapplied 13C.3 migration that stops Undo and Restore lowering the format. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const URL0 = process.env.DATABASE_URL;
const skip = !URL0 && "DATABASE_URL not set (run tests/sql/start-local-db.sh)";
const DB = "wealth_format_test_" + process.pid;
let DB_URL, HH;
const psql = (sql, url = DB_URL) => execFileSync("psql", [url, "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const last = s => s.split("\n").pop();
const lit = v => "$j$" + JSON.stringify(v) + "$j$";
const as = (user, sql) => last(psql(`begin; set local role ${user ? "authenticated" : "anon"}; ${user ? `set local request.jwt.claim.sub = '${user}';` : ""} ${sql}; commit;`));
const ANA = "00000000-0000-0000-0000-0000000000a1", BEN = "00000000-0000-0000-0000-0000000000b2", VIC = "00000000-0000-0000-0000-0000000000c3";
const dir = new URL("../../supabase/migrations/", import.meta.url);
const files = () => readdirSync(dir).filter(f => f.endsWith(".sql")).sort();
const KEEP = "20261207001300_undo_keeps_format.sql";

const save = (user, ops, format) => JSON.parse(as(user, format === undefined
  ? `select public.apply_budget_ops('${HH}', ${lit(ops)}::jsonb)`
  : `select public.apply_budget_ops('${HH}', ${lit(ops)}::jsonb, ${format})`));
const stateOf = () => JSON.parse(psql(`select state from public.budgets where household_id = '${HH}'`));
const put = state => psql(`update public.budgets set state = ${lit(state)}::jsonb where household_id = '${HH}'; delete from public.budget_changes where household_id = '${HH}';`);
const lastChange = () => JSON.parse(psql(`select row_to_json(c) from (select id, changes from public.budget_changes where household_id = '${HH}' order by id desc limit 1) c`));
const undo = (user, id) => JSON.parse(as(user, `select public.undo_budget_change('${HH}', ${id})`));
const restore = (user, id) => JSON.parse(as(user, `select public.restore_budget_version('${HH}', ${id})`));

const V4 = { version: 4, note: "", people: { pa: { id: "pa", name: "Ana", pos: 1 } }, accounts: {}, nw: { reviewed: "", accounts: { s1: { id: "s1", name: "Savings", type: "Savings", balance: 1000, pos: 1, bankRef: "kept" } } } };
const HOME = { id: "h1", name: "Our home", type: "Property", kind: "home", est: true, balance: 700000, pos: 2 };
const LOAN = { id: "m1", name: "Home loan", type: "Debt", kind: "mortgage", property: "h1", balance: 450000, pos: 3 };
const addHome = () => [{ op: "set", path: ["nw", "accounts", "h1"], value: HOME }, { op: "set", path: ["version"], value: 5 }];

before(() => {
  if (skip) return;
  psql(`drop database if exists ${DB}; create database ${DB};`, URL0);
  DB_URL = URL0.replace(/\/postgres(\?|$)/, `/${DB}$1`);
  psql(readFileSync(new URL("./supabase-shim.sql", import.meta.url), "utf8"));
  for (const f of files().filter(f => f < KEEP)) psql(readFileSync(new URL(f, dir), "utf8")); // production today
  psql(`insert into auth.users (id, email) values ('${ANA}','ana@example.com'), ('${BEN}','ben@example.com'), ('${VIC}','vic@example.com');`);
  HH = as(ANA, `select public.create_household('Ana and Ben')`);
  psql(`insert into public.household_members (household_id, user_id, role) values ('${HH}', '${BEN}', 'editor'), ('${HH}', '${VIC}', 'viewer');`);
});

test("the first property and format 5 land together in one save and one history entry", { skip }, () => {
  put(V4);
  const r = save(ANA, addHome(), 5);
  assert.equal(r.state.version, 5); assert.equal(r.state.nw.accounts.h1.balance, 700000);
  assert.equal(r.state.nw.accounts.s1.bankRef, "kept", "unknown fields survive");
  const paths = lastChange().changes.map(c => c.p.join("."));
  assert.deepEqual(paths.sort(), ["nw.accounts.h1", "version"]);
});

test("if any part of that save fails, none of it lands (atomic)", { skip }, () => {
  put(V4);
  assert.throws(() => save(ANA, [...addHome(), { op: "set", path: [], value: 1 }], 5), /path/);
  const s = stateOf();
  assert.equal(s.version, 4); assert.equal(s.nw.accounts.h1, undefined);
});

test("older apps can't write to a format-5 budget: 13C.2-era (format 4) and pre-13C.2 (no format) are both refused", { skip }, () => {
  put(V4); save(ANA, addHome(), 5);
  const before = stateOf();
  assert.throws(() => save(BEN, [{ op: "set", path: ["note"], value: "stale tab" }], 4), /newer version/);
  assert.throws(() => save(BEN, [{ op: "set", path: ["note"], value: "old app" }]), /newer version/);
  assert.throws(() => save(BEN, [{ op: "replace", value: { ...V4, note: "old whole-budget save" } }]), /newer version/);
  assert.deepEqual(stateOf(), before, "nothing changed");
});

test("concurrent edits from 13C.3 apps merge, and the format never goes down", { skip }, () => {
  put(V4); save(ANA, addHome(), 5);
  // Ben's app still had the format-4 picture: it edits Savings and sends no version
  const r = save(BEN, [{ op: "set", path: ["nw", "accounts", "s1", "balance"], value: 1500 }], 5);
  assert.equal(r.state.version, 5); assert.equal(r.state.nw.accounts.h1.balance, 700000); assert.equal(r.state.nw.accounts.s1.balance, 1500);
  assert.throws(() => save(BEN, [{ op: "set", path: ["version"], value: 4 }], 5), /older format|lower/i, "no save may lower it");
  assert.throws(() => save(BEN, [{ op: "set", path: ["version"], value: 6 }], 5), /format/i, "nor write one the app doesn't know");
});

test("a 13C.3 app can still save a format-4 budget that uses nothing new (the lazy upgrade)", { skip }, () => {
  put(V4);
  const r = save(ANA, [{ op: "set", path: ["nw", "accounts", "s1", "balance"], value: 2000 }], 5);
  assert.equal(r.state.version, 4);
});

test("production today: Undo of the upgrade save lowers the format even though later format-5 data is still there (the gap)", { skip }, () => {
  put(V4); save(ANA, addHome(), 5);
  const up = lastChange().id;
  save(BEN, [{ op: "set", path: ["nw", "accounts", "m1"], value: LOAN }], 5); // a later format-5 change by someone else
  const r = undo(ANA, up);
  assert.equal(r.state.version, 4, "the version went back down…");
  assert.ok(r.state.nw.accounts.m1, "…while a format-5 mortgage is still there: why the app never offers this undo");
});

test("with the 13C.3 migration: Undo and Restore keep the format; everything else about them is unchanged", { skip }, () => {
  psql(readFileSync(new URL(KEEP, dir), "utf8"));
  put(V4); save(ANA, addHome(), 5);
  const up = lastChange().id;
  save(BEN, [{ op: "set", path: ["nw", "accounts", "m1"], value: LOAN }], 5);
  const later = lastChange().id;
  // undo of the upgrade: the home goes, the mortgage stays, the format stays 5
  const r = undo(ANA, up);
  assert.equal(r.state.version, 5); assert.equal(r.state.nw.accounts.h1, undefined); assert.ok(r.state.nw.accounts.m1);
  // restore to before the upgrade: the format-4 picture, still marked 5 (never lowered)
  put(V4); save(ANA, addHome(), 5); const up2 = lastChange().id;
  save(BEN, [{ op: "set", path: ["nw", "accounts", "m1"], value: LOAN }], 5);
  save(ANA, [{ op: "set", path: ["note"], value: "after" }], 5);
  const first = JSON.parse(psql(`select min(id) from public.budget_changes where household_id = '${HH}'`));
  assert.equal(first, up2);
  const rs = restore(ANA, up2);
  assert.equal(rs.state.version, 5); assert.equal(rs.state.nw.accounts.h1.balance, 700000); assert.equal(rs.state.nw.accounts.m1, undefined); assert.equal(rs.state.note, "");
  // undo of an ordinary later change still works exactly as before
  const u = undo(BEN, lastChange().id);
  assert.ok(u.state);
  // permissions are unchanged
  assert.throws(() => undo(VIC, later), /Only owners and editors/);
  assert.throws(() => restore(VIC, up2), /Only owners and editors/);
});

test("Undo and Restore of format-4 budgets behave exactly as before (nothing to keep)", { skip }, () => {
  put(V4);
  save(ANA, [{ op: "set", path: ["note"], value: "one" }], 5); const one = lastChange().id;
  save(BEN, [{ op: "set", path: ["note"], value: "two" }], 5);
  assert.equal(undo(BEN, lastChange().id).state.note, "one");
  const rs = restore(ANA, one);
  assert.equal(rs.state.version, 4); assert.equal(rs.state.note, "one");
});

test("snapshots copy property, mortgages and their new fields exactly", { skip }, () => {
  put(V4); save(ANA, addHome(), 5); save(BEN, [{ op: "set", path: ["nw", "accounts", "m1"], value: LOAN }], 5);
  const snap = JSON.parse(as(ANA, `select public.save_snapshot_now('${HH}')`));
  assert.deepEqual(snap.data.nw.accounts.h1, HOME); assert.deepEqual(snap.data.nw.accounts.m1, LOAN);
});

test("the 13C.3 migration refuses to run, changing nothing, in a database without the 13C.2 format check", { skip }, () => {
  const db = DB + "_no_guard", url = URL0.replace(/\/postgres(\?|$)/, `/${db}$1`);
  psql(`drop database if exists ${db}; create database ${db};`, URL0);
  try {
    psql(readFileSync(new URL("./supabase-shim.sql", import.meta.url), "utf8"), url);
    for (const f of files().filter(f => f < "20261204001200")) psql(readFileSync(new URL(f, dir), "utf8"), url);
    assert.throws(() => psql(readFileSync(new URL(KEEP, dir), "utf8"), url), /_budget_format/);
    assert.equal(psql(`select count(*) from pg_proc where proname = '_keep_format'`, url), "0");
    assert.equal(psql(`select pg_get_functiondef('public.undo_budget_change'::regproc) ~ '_keep_format'`, url), "f");
  } finally { psql(`drop database if exists ${db};`, URL0); }
});

test("the prepared rollback puts Undo and Restore back exactly as production has them, with the same permissions", { skip }, () => {
  const def = fn => psql(`select pg_get_functiondef('public.${fn}'::regproc)`);
  const grants = () => psql(`select string_agg(r || ':' || has_function_privilege(r, 'public.undo_budget_change(uuid,bigint)', 'execute') || has_function_privilege(r, 'public.restore_budget_version(uuid,bigint)', 'execute'), ',' order by r) from unnest(array['anon','authenticated']) r`);
  // production today = the definitions from history.sql (13C.2 didn't touch these two)
  const db = DB + "_prod", url = URL0.replace(/\/postgres(\?|$)/, `/${db}$1`);
  psql(`drop database if exists ${db}; create database ${db};`, URL0);
  let prodUndo, prodRestore, prodGrants;
  try {
    psql(readFileSync(new URL("./supabase-shim.sql", import.meta.url), "utf8"), url);
    for (const f of files().filter(f => f < KEEP)) psql(readFileSync(new URL(f, dir), "utf8"), url);
    const d = fn => psql(`select pg_get_functiondef('public.${fn}'::regproc)`, url);
    prodUndo = d("undo_budget_change"); prodRestore = d("restore_budget_version");
    prodGrants = psql(`select string_agg(r || ':' || has_function_privilege(r, 'public.undo_budget_change(uuid,bigint)', 'execute') || has_function_privilege(r, 'public.restore_budget_version(uuid,bigint)', 'execute'), ',' order by r) from unnest(array['anon','authenticated']) r`, url);
  } finally { psql(`drop database if exists ${db};`, URL0); }
  psql(readFileSync(new URL(KEEP, dir), "utf8")); // applied (again: harmless)
  assert.notEqual(def("undo_budget_change"), prodUndo);
  const RB = new URL("../../supabase/rollback/20261207001300_undo_keeps_format_rollback.sql", import.meta.url);
  psql(readFileSync(RB, "utf8")); psql(readFileSync(RB, "utf8")); // twice: harmless
  assert.equal(def("undo_budget_change"), prodUndo);
  // the restore text differs from history.sql only by a comment production doesn't have; compare without comments
  const noComments = t => t.replace(/^\s*--.*\n/gm, "");
  assert.equal(noComments(def("restore_budget_version")), noComments(prodRestore));
  // and both match production's live fingerprints exactly (read-only check on 7 Dec 2026)
  const md5 = fn => psql(`select md5(pg_get_functiondef('public.${fn}'::regproc))`);
  assert.equal(md5("undo_budget_change"), "22ffe11dc3fb9d58010ee783d4bf1f36");
  assert.equal(md5("restore_budget_version"), "afc6833b37f98b74c40519c0f3e4cc77");
  assert.equal(grants(), prodGrants); assert.equal(prodGrants, "anon:falsefalse,authenticated:truetrue");
  // and the old behaviour (the gap) is back, which is what "rolled back" means
  put(V4); save(ANA, addHome(), 5); const up = lastChange().id;
  save(BEN, [{ op: "set", path: ["nw", "accounts", "m1"], value: LOAN }], 5);
  assert.equal(undo(ANA, up).state.version, 4);
  psql(readFileSync(new URL(KEEP, dir), "utf8")); // leave the database as the other tests expect
});
