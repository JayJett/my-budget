/* Phase 13C.2: the database refuses saves that could damage a budget saved in a newer format.
   Throwaway Postgres only (see tests/sql/start-local-db.sh). */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const URL0 = process.env.DATABASE_URL;
const skip = !URL0 && "DATABASE_URL not set (run tests/sql/start-local-db.sh)";
const DB = "format_guard_test_" + process.pid;
let DB_URL, HH, OTHER;
const psql = (sql, url = DB_URL) => execFileSync("psql", [url, "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const last = s => s.split("\n").pop();
const lit = v => "$j$" + JSON.stringify(v) + "$j$";
const as = (user, sql) => last(psql(`begin; set local role ${user ? "authenticated" : "anon"}; ${user ? `set local request.jwt.claim.sub = '${user}';` : ""} ${sql}; commit;`));
const ANA = "00000000-0000-0000-0000-0000000000a1", BEN = "00000000-0000-0000-0000-0000000000b2", VIC = "00000000-0000-0000-0000-0000000000c3", EVE = "00000000-0000-0000-0000-0000000000e4";
const dir = new URL("../../supabase/migrations/", import.meta.url);
const files = () => readdirSync(dir).filter(f => f.endsWith(".sql")).sort();
const GUARD = "20261204001200_budget_format_guard.sql";

/** Save with the 2-argument call (apps from before 13C.2) or with p_format. */
const save = (user, hh, ops, format) => JSON.parse(as(user, format === undefined
  ? `select public.apply_budget_ops('${hh}', ${lit(ops)}::jsonb)`
  : `select public.apply_budget_ops('${hh}', ${lit(ops)}::jsonb, ${format === null ? "null" : format})`));
const stateOf = hh => JSON.parse(psql(`select state from public.budgets where household_id = '${hh}'`));
const counts = hh => psql(`select (select count(*) from public.budget_changes where household_id = '${hh}') || '/' || (select count(*) from public.budget_backups where household_id = '${hh}') || '/' || (select seq from public.budgets where household_id = '${hh}')`);
const put = (hh, state) => psql(`update public.budgets set state = ${lit(state)}::jsonb where household_id = '${hh}'`);

const V4 = { version: 4, note: "", people: { pa: { id: "pa", name: "Ana", pay: 2000, pos: 1 } }, accounts: { js: { id: "js", name: "Spending", split: { pa: 0.5 }, pos: 1 } } };
const V5 = { ...V4, version: 5, nw: { reviewed: "", accounts: { h1: { id: "h1", name: "House", type: "Property", balance: 650000, pos: 1 } } }, future: { kept: true } };

before(() => {
  if (skip) return;
  psql(`drop database if exists ${DB}; create database ${DB};`, URL0);
  DB_URL = URL0.replace(/\/postgres(\?|$)/, `/${DB}$1`);
  psql(readFileSync(new URL("./supabase-shim.sql", import.meta.url), "utf8"));
  // every migration up to (not including) the guard: the database as production has it today
  for (const f of files().filter(f => f < GUARD)) psql(readFileSync(new URL(f, dir), "utf8"));
  psql(`insert into auth.users (id, email) values ('${ANA}','ana@example.com'), ('${BEN}','ben@example.com'), ('${VIC}','vic@example.com'), ('${EVE}','eve@example.com');`);
  HH = as(ANA, `select public.create_household('Ana and Ben')`);
  OTHER = as(EVE, `select public.create_household('Eve')`);
  psql(`insert into public.household_members (household_id, user_id, role) values ('${HH}', '${BEN}', 'editor'), ('${HH}', '${VIC}', 'viewer');`);
  put(HH, V4); put(OTHER, V4);
});

test("before the guard: a 2-argument save works and a p_format save is unknown (what the app falls back from)", { skip }, () => {
  assert.equal(save(ANA, HH, [{ op: "set", path: ["note"], value: "before" }]).state.note, "before");
  assert.throws(() => save(ANA, HH, [{ op: "set", path: ["note"], value: "x" }], 4), /function public\.apply_budget_ops\(.*\) does not exist/);
});

test("the guard applies on top of existing budgets without changing any of them", { skip }, () => {
  const before = [stateOf(HH), stateOf(OTHER), counts(HH), counts(OTHER)];
  psql(readFileSync(new URL(GUARD, dir), "utf8"));
  assert.deepEqual([stateOf(HH), stateOf(OTHER), counts(HH), counts(OTHER)], before);
  assert.equal(psql(`select count(*) from pg_proc where proname = 'apply_budget_ops'`), "1", "one function, no ambiguous overloads");
});

test("same-format saves work, with and without p_format (apps from before 13C.2 keep working)", { skip }, () => {
  assert.equal(save(ANA, HH, [{ op: "set", path: ["note"], value: "old app" }]).state.note, "old app");
  assert.equal(save(BEN, HH, [{ op: "set", path: ["note"], value: "new app" }], 4).state.note, "new app");
  assert.equal(save(BEN, HH, [{ op: "set", path: ["note"], value: "null format" }], null).state.note, "null format");
});

test("roles and household isolation are unchanged", { skip }, () => {
  assert.throws(() => save(VIC, HH, [{ op: "set", path: ["note"], value: "x" }], 4), /view-only/);
  assert.throws(() => save(EVE, HH, [{ op: "set", path: ["note"], value: "x" }], 4), /Not a member/);
  assert.throws(() => save(null, HH, [{ op: "set", path: ["note"], value: "x" }], 4), /permission denied|Not signed in/);
  assert.throws(() => save(ANA, HH, [], 0), /Unknown app format/);
});

test("a newer app can upgrade a budget to its format (with a backup), and history records it", { skip }, () => {
  const [changes] = counts(HH).split("/");
  const r = save(ANA, HH, [{ op: "replace", value: V5, reason: "Upgrade to version 5" }], 5);
  assert.deepEqual(r.state, V5);
  assert.ok(r.change_id);
  assert.equal(Number(counts(HH).split("/")[0]), Number(changes) + 1);
  assert.equal(JSON.parse(psql(`select state from public.budget_backups where household_id = '${HH}' order by id desc limit 1`)).version, 4);
});

test("an older app can't change a newer budget at all: field changes, deletes or a whole-budget save", { skip }, () => {
  const before = [stateOf(HH), counts(HH)];
  const attempts = [
    [[{ op: "set", path: ["note"], value: "stale tab" }], undefined],    // app from before 13C.2
    [[{ op: "set", path: ["note"], value: "stale tab" }], 4],            // 13C.2 app, format 4
    [[{ op: "set", path: ["nw", "accounts", "h1", "type"], value: "Savings" }], 4],
    [[{ op: "del", path: ["future"] }], undefined],
    [[{ op: "replace", value: V4, reason: "Upgrade from version 5 to version 4" }], undefined],
    [[{ op: "replace", value: { ...V5, version: 4 }, reason: "Converted a save from the old app" }], 4],
  ];
  for (const [ops, format] of attempts) {
    assert.throws(() => save(BEN, HH, ops, format), /newer version of Moni Money/);
  }
  assert.deepEqual([stateOf(HH), counts(HH)], before, "nothing saved, no history, no backup, seq unchanged");
});

test("the newer app keeps saving normally", { skip }, () => {
  const r = save(ANA, HH, [{ op: "set", path: ["nw", "accounts", "h1", "balance"], value: 660000 }], 5);
  assert.equal(r.state.nw.accounts.h1.balance, 660000);
  assert.deepEqual(r.state.future, { kept: true });
});

test("no save may lower or remove the format, or write a format the app doesn't declare", { skip }, () => {
  const before = stateOf(HH);
  assert.throws(() => save(ANA, HH, [{ op: "set", path: ["version"], value: 4 }], 5), /older format/);
  assert.throws(() => save(ANA, HH, [{ op: "del", path: ["version"] }], 5), /older format/);
  assert.throws(() => save(ANA, HH, [{ op: "replace", value: { note: "no version" } }], 5), /older format/);
  assert.throws(() => save(EVE, OTHER, [{ op: "set", path: ["version"], value: 6 }], 4), /format this app doesn.t know/);
  assert.throws(() => save(EVE, OTHER, [{ op: "set", path: ["version"], value: 5 }]), /format this app doesn.t know/, "an old app can't write a newer format either");
  assert.deepEqual(stateOf(HH), before);
  assert.equal(stateOf(OTHER).version, 4);
});

test("an unreadable or text version counts as too new (fail safe); a numeric text version is read as a number", { skip }, () => {
  put(OTHER, { ...V4, version: "five" });
  assert.throws(() => save(EVE, OTHER, [{ op: "set", path: ["note"], value: "x" }], 4), /newer version/);
  put(OTHER, { ...V4, version: 4.5 });
  assert.throws(() => save(EVE, OTHER, [{ op: "set", path: ["note"], value: "x" }], 4), /newer version/);
  put(OTHER, { ...V4, version: " 4 " });
  assert.equal(save(EVE, OTHER, [{ op: "set", path: ["note"], value: "ok" }], 4).state.note, "ok");
  put(OTHER, V4);
});

test("an empty budget (a brand-new household) and older budgets without a version still save", { skip }, () => {
  put(OTHER, {});
  assert.equal(save(EVE, OTHER, [{ op: "replace", value: V4, reason: "Setup" }], 4).state.version, 4);
  put(OTHER, { note: "v3-ish, no version" });
  assert.equal(save(EVE, OTHER, [{ op: "replace", value: V4, reason: "Upgrade to version 4" }]).state.version, 4);
});

test("the error tells the app what happened (hint), so it can show the update screen", { skip }, () => {
  const hint = psql(`begin; set local role authenticated; set local request.jwt.claim.sub = '${BEN}';
    create temp table h(v text) on commit drop;
    do $$ declare t text; begin perform public.apply_budget_ops('${HH}', '[]'::jsonb, 4);
    exception when others then get stacked diagnostics t = pg_exception_hint; insert into h values (t); end $$;
    select v from h; commit;`);
  assert.equal(last(hint), "mb_newer_format");
});
