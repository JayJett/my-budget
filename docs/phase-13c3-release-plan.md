# Phase 13C.3 release plan (PR #49)

Read-only checks on production, 7 December 2026. Nothing has been changed.

## Where production is today

| Part | Today | After release |
|---|---|---|
| App (GitHub Pages) | `main` @ `79f996f` (13C.2, deployed 5 Dec, status success) | PR #49 head (`752e65f`, all CI green) |
| Database | Last migration `20261204215518 budget_format_guard`; 3 budgets, **all format 4** | + `undo_keeps_format` |
| `undo_budget_change` / `restore_budget_version` | md5 `22ffe11d…` / `afc6833b…`; run by authenticated (not anon) | Same, plus one line each |
| `send-reminders` | v8, `verify_jwt` off, identical to `main` | v9 from the PR, `verify_jwt` off |
| Backups | Free plan: **no** daily backups or point-in-time recovery available to restore | No change |

## Progress
- 7 Dec: read-only preflight passed; before-fingerprints taken (3 budgets, all format 4).
- 7 Dec: **step 3 done, PASS.** `undo_keeps_format` applied (recorded as `20261207005559`). Budget fingerprints and all row counts identical before and after; no edits in between. New function fingerprints: undo `9f194da3…`, restore `f08aec16…`, `_keep_format` `0242f982…`, identical to the versions the SQL tests run. Permissions and RLS unchanged.
- 7 Dec: **step 4 done, PASS.** `send-reminders` v9 deployed (ACTIVE, `verify_jwt` off, secrets untouched). All 13 deployed files byte-identical to PR #49. Synthetic test of the deployed code against v8: format 3/4 identical, format 5 now handled (v8 skipped them). No runs, notifications or errors during deployment. The first live run (19:30 UTC) is checked read-only afterwards.
- Next: step 5 (merge PR #49), awaiting your "go".

## 1. Is the database change needed?

**What it protects:** the live 13C.2 app offers Undo on every history entry. Suppose someone on a phone still running 13C.2 undoes the save that added the household's first property, after later edits added more new-style data (a mortgage link, say). The budget drops back to format 4 while that data is still in it. The old app would then open it, leave property out of net worth, and could edit those items.

**Without the migration (possible, not recommended):**
- The 13C.3 app already hides that Undo and re-marks such a budget as format 5 when it loads.
- The remaining gap is only a phone that hasn't updated yet. You'd manage it by updating every phone before anyone adds a property.
- That relies on people, not the database, so it is weaker.

**With the migration (recommended):**
- It is the narrowest fix: one line in each of Undo and Restore, plus a tiny helper.
- It reads and writes no rows when applied.
- Until a budget is format 5, it changes nothing. Today all 3 are format 4, so the new line has no effect until the app release.
- It can go live on its own, before anything else.

## 2. Recovery precaution for this migration

The migration changes **only the definitions of two functions** (and adds one helper). So the recovery point that matters is the exact code of those two functions as production has it now.

**Function code: done, and proven usable.**
- `supabase/rollback/20261207001300_undo_keeps_format_rollback.sql` holds production's two functions **verbatim**, read from production today.
- A SQL test applies the migration, runs the rollback twice, and checks that the fingerprints equal production's live ones (`22ffe11d…`, `afc6833b…`), with the same permissions.
- Rolling back is one SQL run of under a second.

**Data: proven unchanged rather than copied.**
- Just before applying, and again just after, take one read-only fingerprint per budget (`md5(state::text)`) plus row counts.
- These must match. Only fingerprints are returned; no figures are shown.
- This reads production budgets, so it needs your OK.

**Being clear about the limits:**
- There is **no independent copy of the financial data** today. The free plan has no restorable backups, and an in-app export is not proof.
- This migration does not add risk to stored data, so I don't consider a data copy necessary for it.
- If you want one anyway, the one supported free-plan way is to run this on your own computer: `supabase db dump --data-only -f moni-data.sql` (plus `--role-only` and the default schema dump). It asks for your database password on your computer only, and the file stays with you.
- A dump only counts as recoverable once it has been loaded into a scratch database. That is extra work and is optional for this release.

## 3. Release order (each step is a separate approval)

| # | Step | Who | Check afterwards | Rollback |
|---|---|---|---|---|
| 1 | Confirm production is still as above: function fingerprints, migration list, function v8, Pages @ `79f996f` | me, read-only | — | — |
| 2 | Before-fingerprint of budgets and row counts | me, read-only, **your OK** | — | — |
| 3 | Apply `20261207001300_undo_keeps_format.sql` | me, **your OK** | `_keep_format` exists. Fingerprints of the two functions changed. anon still can't run them. Budget fingerprints and counts identical to step 2. | Run the rollback file. Fingerprints return to `22ffe11d…`/`afc6833b…`. |
| 4 | Deploy `send-reminders` from PR #49 (v9, `verify_jwt` off) | me, **your OK** | Shows v9 ACTIVE. Next scheduled run's log has no errors. | Redeploy `main`'s `supabase/functions/send-reminders/` (same as v8). |
| 5 | Merge PR #49, then GitHub Pages deploys | me, **your "go"** | The Pages deployment for the merge commit says success | Revert PR (see note) |
| 6 | Check on your phone | you | See below | — |

Steps 3 and 4 don't depend on each other, but both must come before step 5.

**Note on step 5's rollback:** reverting the app is safe until a household adds its first property. After that, that household needs 13C.3, and the old app asks them to update. So after that point, fix forward instead of reverting.

## 4. Checks after release (step 6)

1. Open the app and accept the update prompt (or reload once). Wealth should show the **same net worth as before**. Existing format-4 budgets are counted exactly as before; unit tests cover this.
2. **Undo:** change something harmless (a note), then Undo it from History.
3. Check Payday shows the same figures as before.
4. Reminders arrive as usual at the next scheduled time.
5. **Only when every phone in the household has updated:** add the first property or mortgage, if you want to. This moves that budget to format 5 for good. That's by design: it never goes back.

**What existing tests already cover:**

| Check | Tests |
|---|---|
| Values kept and data untouched | Unit (410) and browser (406) |
| Undo/Restore keep the format | SQL, `wealth-format` |
| Permissions | SQL roles and isolation tests, plus the migration test (viewers refused) |
| Payday | Unit and SQL payday tests |
| Reminders on format 4 and 5 | Side-by-side v8 comparison, plus the unit reminder tests |

No new tests were needed.

## GO / NO-GO

| Step | Verdict |
|---|---|
| 3 Database migration | **GO**, on your approval. The function code is captured and its restore is proven, and a before/after check shows data is unchanged. |
| 4 Reminders function | **GO**, on your approval. |
| 5 Merge and Pages | **GO** after 3 and 4, on your "go". |

**Risk I'm accepting:** there is still no independent copy of the financial data, the same as for every release so far. Section 2 explains how to make one if you want it.
