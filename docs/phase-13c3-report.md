# Phase 13C.3: Assets and Liabilities, implementation report

Branch: `phase-13c3-wealth` · Draft PR: see the link at the end · Design: PR #48 (`docs/phase-13c3-stage-a.md`, kept as documentation)

Nothing has been merged or deployed, and production Supabase has not been changed. Only synthetic data was used: no real financial records were read or written.

## 1. Summary

Wealth can now hold **property** and **other assets** (vehicles, a business, anything else), plus **categories** for existing accounts and debts. These are things like term deposits, managed funds, mortgages, student loans, credit cards, car finance and buy-now-pay-later.

What's new, in plain words:

- **Two new types, and an optional category.** The five existing account types are unchanged. `Property` and `Asset` are new, and an optional `kind` says what something is. An account without a kind reads exactly as before.
- **Net worth is worked out in whole cents.** Each item is counted once, on one side. A blank value is **not $0**: it isn't counted, and the total says "Net worth so far" with a plain note: "2 items have no value yet, so they aren’t counted." A type this version doesn't recognise is never guessed at. It isn't counted, and the page says so. A known $0 stays $0.
- **Estimates are marked.** A value can be marked as an estimate (homes and cars are by default) and shows an **Est.** tag. The total shows "Includes $X of estimated values". An optional "Valued" date is kept. After 12 months a quiet **Update value** appears. Values are never changed or guessed by the app.
- **Mortgages can be linked to a property.** The property shows its **equity** (value minus linked mortgages) as a breakdown under it. Equity is shown for information only. The property is counted once as an asset and each mortgage once as a debt, so nothing is counted twice. Deleting a property keeps its mortgages, unlinks them, and says so first.
- **Ownership is a label only.** Items are "Shared" or a person's name. There are no ownership percentages, no personal equity and no personal net-worth totals. The household total is the only total.
- **A new Add flow.** "What would you like to add?" → An asset / A liability → a category → a short form. **Nothing is saved until you press Add**, and then it's a single save. Cancelling leaves nothing behind.
- **The edit sheet:**
  - A Category list replaces the type buttons.
  - The estimate switch and Valued date.
  - "Which property?" for mortgages.
  - On a property: equity, linked mortgages, Link and Unlink.
- **Progress:**
  - Property and Other assets rows (and chart series) appear only when they apply.
  - A newly added account is explained as "part of the change, not growth".
  - A changed estimate is called a changed estimate.
  - No causes are invented. Snapshots are shown exactly as stored.
- **Setup (D5):** the Debts step asks "What kind?" (Mortgage, Student loan, Credit card, Car loan, Other). A mortgage can take "Your home’s estimated value", which adds the home as an estimate linked to the mortgage. No value means no home.
- **Unchanged:** the investment forecast (still only Investment accounts), the Payday Playbook (term deposits aren't offered as somewhere to send pay; existing links still work), goals, budgets, spending and all existing figures.

### The budget format (lazy upgrade)
- A budget stays **format 4** until it first uses something new: a property, another asset, a category, an estimate or a link. That one save also moves it to **format 5**, in the same database transaction. So the previous app version keeps working for households that never use the new features.
- The format never goes down after that.
- The live format guard (Phase 13C.2, already in production) refuses saves from older apps to a format-5 budget, so an older app can't overwrite newer data.

## 2. Tests

All runs used synthetic households (`tests/wealth-fixtures.js`), with totals worked out by hand in that file.

| Suite | Command | Result |
|---|---|---|
| Unit, NZ time | `TZ=Pacific/Auckland npm test` | **410 passed, 0 failed** |
| Unit, UTC | `TZ=UTC npm test` | **410 passed, 0 failed** |
| Database (local Postgres) | `npm run test:sql` | **124 passed, 0 failed** |
| Browser (Chromium), whole suite | `npm run test:browser` | **406 passed, 0 failed (commit e68061b; later commit changes only SQL/docs/unit tests)** |

### Calculation tests (`tests/wealth.test.js`)
- Every category maps to exactly one type, one side and one screen group.
- Accounts from before 13C.3 keep their meaning exactly: no kind is needed and nothing is converted.
- Blank is not zero: a known $0 counts, while a blank value is left out and named.
- Whole cents: decimals never drift. Large and small amounts add exactly.
- Amount rules: from $0 to $100 million, with debts entered as positive numbers.
- Existing negative balances are added up exactly as before.
- Property links: several mortgages can link to one property; broken links are ignored, never removed; an unlinked debt still counts.
- A shared home is one record, so the household total counts it once.
- Estimated values are tagged, totalled and flagged for review after 12 months, and never changed.
- Existing budgets' net worth, cash, investments, KiwiSaver and debt figures are unchanged. The browser baseline test also checks every Wealth figure against the values recorded before the redesign, in four situations × three periods.
- The investment forecast never includes KiwiSaver, term deposits, property, vehicles or a business.
- Adding assets or liabilities never changes the payday plan.
- Historical snapshots give exactly the totals they always did.
- Comparisons show Property and Other assets only when either side has them.
- Progress explains newly recorded accounts and changed estimates, and never claims a cause it can't see.

Hand-worked totals checked include:

| Household | Net worth | Estimated | Equity |
|---|---|---|---|
| Couple | $316,050.18 | $794,000 | Home: $229,600 |
| Investor (two properties, four mortgages, one unlinked) | $645,400.50 | $1,510,000 | Home: $480,000; rental: $159,999.50 |
| Blanks | −$250,000, marked incomplete | – | Missing value shows "—" |

### Compatibility and format tests
`tests/wealth.test.js`:
- Format 5 is needed only once something new is used. It's written in the same save, and it never goes lower.
- A saved format-4 document can't carry format-5 data, whatever path builds it.
- Formats 4 and 5 are both current; 6 is newer; v3 still converts to 4.
- Unknown fields and new-format fields survive load and save byte for byte.
- Concurrent edits: two people's changes to different accounts both survive, and the format only goes up.
- Undo is never offered for the change that raised the format. Restore stays available.

`tests/wealth-store.test.js` (the app's save queue):
- Adding the first property sends **one** save with the account and format 5 together.
- Opening a format-4 budget sends nothing, and ordinary edits stay format 4.
- After the upgrade, deleting the property never sends a lower format.
- If another 13C.3 app adds a home while this one edits savings, both survive.
- Stale clients: an older app's save is refused and changes nothing.
- A queued offline edit from a format-4 draft replays onto the format-5 budget without losing the home.
- A whole-budget save queued in format 4 is held (never sent) once the budget is format 5.
- A home added offline is kept as a format-5 draft, then sent as one save.
- A format-4 document holding format-5 data is re-marked 5 with one small save.
- Live updates in format 5 are taken in place.
- Importing a format-4 backup into a format-5 budget is saved as 5.

`tests/sql/wealth-format.test.js` (against the real database functions):
- The first property and format 5 land in one save and one history entry. If any part fails, none of it lands.
- 13C.2-era and older apps are both refused.
- Concurrent 13C.3 saves merge, and the format never goes down.
- A format-4 budget that uses nothing new still saves.
- **The production gap is shown:** Undo of the upgrade save lowers the format.
- **With the new migration,** Undo and Restore keep the format and are otherwise unchanged.
- Undo and Restore of format-4 budgets behave exactly as before.
- Snapshots copy the new fields exactly.

### Interface tests (`tests/browser/wealth-ui.test.js`, plus the updated `networth-ui.test.js`)
- **Household totals and labels:** the couple, investor and blanks households show every total, estimate, equity and label correctly; incomplete totals are worded as such; unknown types are kept untouched.
- **Adding:**
  - A mortgage then its home: one save each, and the format moves to 5 once.
  - Amounts are checked before anything is saved.
  - Cancelling sends no save at all.
  - A new mortgage pre-links only to a property of the matching kind.
  - Suggested names never clash (goals find accounts by name).
- **Editing:**
  - The edit sheet covers estimate, valued date, re-dating on a new value, category, linking and unlinking.
  - "Update value" appears after 12 months.
  - Deleting a property keeps its mortgages.
- **Roles and setup:** viewers can look but not change anything; setup D5 is covered.
- **Progress:** notes explain new accounts and leave old snapshots exactly as stored.
- **Offline:** a home added with no connection is saved as format 5 on reconnecting.
- **Household switching:** nothing crosses between households.
- **Exports:**
  - The CSV has Category, Estimated, Valued and Linked property columns.
  - The JSON backup is named `_v5_` and keeps every field.
  - Importing it into a format-4 household works.
- **Layout:** at 320, 390, 430, 768 and 1280px, in light and dark, nothing goes sideways or gets cut off, and every tap target is at least 44px.

## 3. Screenshots

These are in `docs/phase-13c3/impl/`. All use synthetic households, rendered in Chromium (not a real iPhone).

- **Wealth page, phone:**
  - 320, 390 and 430px, each in light and dark.
  - Each has a top view (hero and first groups) and a property view (equity, other assets, owed).
  - Files: `wealth-<width>-<theme>-top.png` and `wealth-<width>-<theme>-property.png`.
- **Wealth page, tablet and desktop:** `wealth-768-*.png` and `wealth-1280-*.png`.
- **Add flow, 390px, light and dark:**
  - `add-1-choose`
  - `add-2-asset-categories`
  - `add-3-property-form`
  - `add-4-liability-categories`
  - `add-5-mortgage-form-error` (the amount check)
- **Editing, 390px:** `edit-property-top`, `edit-property-equity` and `edit-mortgage`.
- **Incomplete total:** `incomplete-390-*`.
- **Also generated by the browser tests** (in `tests/browser/screenshots/`, not committed):
  - Setup's mortgage sheet: `wealth-setup-mortgage-390.png`.
  - Progress: `wealth-progress-390.png`.

## 4. Release readiness review

> **Superseded for the release steps:** the order, GO/NO-GO and recovery precaution are now in `docs/phase-13c3-release-plan.md` (7 Dec). Sections 4.4 and 4.5 below are kept for the record.

Everything in this section was checked **read-only** against production (project `my-budget`) on 6 December 2026. Nothing in production was changed.

What production has today:
- Migrations up to and including `20261204215518 budget_format_guard` (the 13C.2 format check is live).
- 3 households, 3 budgets, **all format 4**. No budget is format 5 yet.
- RLS is on for `budgets`, `budget_changes`, `budget_backups` and `budget_snapshots`. None of them has an insert, update or delete policy, so apps can't write these tables directly.
- The only functions that write a budget are `apply_budget_ops` (format-checked), `undo_budget_change` and `restore_budget_version` (not format-checked), and the internal `_save_budget`, which apps can't call.
- `send-reminders` is **version 8** (not v6), active, with `verify_jwt` off. Its files are byte-for-byte the same as `main`'s `supabase/functions/send-reminders/`.

### 4.1 The `undo_keeps_format` migration: independent review

**File:** `supabase/migrations/20261207001300_undo_keeps_format.sql` (not applied).

**How it was reviewed:** a separate reviewer, given only the files and not my conclusions, plus my own diff against production's live function definitions.

| Area | Finding |
|---|---|
| Security | `_keep_format` is a pure helper: no table access, not SECURITY DEFINER, `search_path` pinned. Execute is revoked from public, anon and authenticated. Undo and Restore keep exactly today's grants: authenticated yes, anon no. These match production's live ACL. The owner/editor check is unchanged. No dynamic SQL. |
| Behaviour | Each function differs from production by **one added line** (`_keep_format(...)` just before the save). Error messages, the "skipped" list, `undone_at`, and history entries are all identical. Format-4 budgets behave exactly as before. **One visible difference:** an Undo of a change that *only* raised the format now does nothing (there's nothing else to undo). The app already hides that Undo. |
| Edge cases | Tested directly: missing, string, null or unreadable versions. In every case the format is kept or the save is treated as "too new", which fails safe. |
| Concurrency | No new race. The budget row stays locked (`FOR UPDATE`) and `_keep_format` works on the locked copy. Undo/Restore and normal saves still queue on that same lock. A double Undo of one change behaves as today: the second finds nothing left to undo and writes nothing. |
| Re-running | Safe: `create or replace` plus the same grants. Function signatures are unchanged. |
| Order dependency | The reviewer's main point: it needs the 13C.2 function `_budget_format`. That **is** live in production. **Change made:** the migration now starts with a check that stops, changing nothing, if `_budget_format` is missing. A SQL test covers this. |

**Rollback (prepared, not applied):** `supabase/rollback/20261207001300_undo_keeps_format_rollback.sql`.
- It re-creates both functions as production has them now, with the same grants, in one transaction. `_keep_format` is left in place, unused, because dropping it first would break Undo and Restore.
- A SQL test applies the migration, runs the rollback twice, and checks two things: the definitions and permissions equal production's, and the old behaviour is back.
- Production's live Restore differs from the repo copy only by one missing comment line, so the two behave identically.

**Verdict:** safe to apply as written, once the backup prerequisites in 4.5 are met.

### 4.2 Can format 5 be released without an unsafe window?

**Yes, but only in this order: database migration → Edge Function → Pages.**

**What older apps can do once a budget is format 5:**

| Older app | Normal save | Undo / Restore |
|---|---|---|
| 13C.2 (today's) | Refused by the live guard (`mb_newer_format`), including edits queued while offline | Allowed (see below) |
| Pre-13C.2 (no format sent) | Refused (tested in SQL) | Allowed (see below) |

Undo and Restore are computed by the database from history, so an older app can't use them to write new data. The only harm they can do is lower the format, which is exactly what the migration stops.

**Why the migration must come before Pages:**
- Today's live 13C.2 app still offers Undo on every history entry.
- If 13C.3 went live first, someone on an older cached copy could Undo the save that added the first property. That sets the budget back to format 4 while a later mortgage or property is still there.
- The older app could then open and save that budget, and data it doesn't understand would be at risk.
- With the migration applied first, that Undo keeps format 5, so older apps stay locked out.

**Before Pages, nothing can create format 5:** the live app never writes it, and the migration has no effect on format-4 budgets. So applying the migration early is harmless.

**Remaining gap:**
- An older app can still Undo or Restore on a format-5 budget, for example undoing someone's "add property".
- That puts the budget back to an earlier state from its own history, still marked format 5.
- A 13C.3 app does exactly the same today, and the 13C.3 model copes with a mortgage whose property was removed (it simply shows as unlinked).

### 4.3 `send-reminders`: verified against production v8

**What changes on the branch:**
- The function's own code (`index.ts`, `run.js`, `reminders.js`, `push-policy.js`, `webpush.js`) is unchanged.
- Only its copy of the model changes: `migrate.js` (formats 4 and 5), `schema.js`, `calc.js` (net worth now from the shared engine), plus the new `wealth.js`.
- The function only **reads** budgets. It never writes state. Reminders use only `nw.reviewed` from the Wealth data.

**Comparison test:** the production v8 source and the branch source were run side by side on synthetic budgets, covering every reminder type, each person, and 60 days:

| Synthetic budget | Format | v8 (production) | Branch |
|---|---|---|---|
| rich (raw, old) | 3 | 189 reminders | identical |
| rich | 4 | 189 reminders | identical |
| everyday only | 4 | 120 reminders | identical |
| savings + KiwiSaver | 4 | 120 reminders | identical |
| student, homeowner, investor, couple, blank | 5 | **skipped** ("saved by a newer version") | reminders produced |

So redeploying changes nothing for today's three (format-4) budgets. It only matters once a budget becomes format 5. If Pages went first, that household's reminders would be skipped, safely (nothing wrong is sent), until the redeploy.

**Deployment plan (not done; needs your OK):**
1. Keep a record of v8: the files equal `main`'s `supabase/functions/send-reminders/`, and an extracted copy was kept during this review.
2. Deploy the branch's `supabase/functions/send-reminders/` folder unchanged (run `node tools/sync-function.mjs` first; it is already in sync). **Keep `verify_jwt` off**, as v8 has it.
3. Check: the function shows version 9, ACTIVE. The next scheduled run's log shows no errors. Optionally, one manual run where you confirm a reminder arrives as before.

**Rollback:** redeploy `main`'s `supabase/functions/send-reminders/` folder (identical to v8), again with `verify_jwt` off. Nothing is stored by the function, so there is nothing else to undo.

### 4.4 GO / NO-GO, in order

| Step | What | Status now | Condition for GO |
|---|---|---|---|
| 0 | Backup and recovery evidence (4.5) | **NO-GO**: not yet provided | You complete items 1–4 in 4.5 |
| 1 | Database: apply `20261207001300_undo_keeps_format.sql` | **NO-GO** until step 0; then **GO** with your explicit OK | Step 0 done. Before/after checks in 4.5 item 5. Rollback file ready. |
| 2 | Edge Function: redeploy `send-reminders` (v8 → v9) | **GO** with your explicit OK (independent of the database, but do it before step 3) | `verify_jwt` off. v8 source kept for rollback. |
| 3 | Pages: merge this PR (13C.3 app) | **NO-GO** until steps 1 and 2 are done; then **GO** on your "go" | Migration live (checked with `select count(*) from pg_proc where proname = '_keep_format'` = 1). Function v9 live. CI green. |
| 4 | After release | — | Open the app on your phone, reload once (service worker update), and check Wealth. A real-phone check has **not** been done by me. |

Rolling back Pages (reverting the merge) is safe at any point. Budgets already at format 5 stay locked to 13C.3+ apps, so after a revert those households would be asked to update until 13C.3 is re-released. Plan to roll back by fixing forward, not by reverting, once anyone has added a property.

### 4.5 Backup and recovery evidence needed before any database change

Production recovery has not been independently verified. As far as I can see, the free plan has **no point-in-time recovery and no downloadable daily backups**. You can confirm this in the dashboard under Database → Backups. Before step 1:

1. **A fresh full backup taken by you.**
   - Run `supabase db dump` three times, for roles, schema and data. The Supabase CLI asks for your database password on your computer; never paste it in chat.
   - Or use the dashboard's database connection with `pg_dump`.
   - Keep the files off the project.
2. **A restore drill.**
   - Load those files into a throwaway database: a local Postgres, or a second free project you delete afterwards.
   - Show that the row counts match production: households (3), budgets (3), budget_changes (63 as of this review), members, snapshots, backups.
   - Show that each restored budget's `md5(state::text)` matches production's.
3. **App-level backups as a second copy:** in the app, download a JSON backup of each household (menu → Data & backups → Download a backup).
4. **The rollback pieces in hand:**
   - the rollback SQL file (above)
   - the migration list (ends at `20261204215518 budget_format_guard`)
   - today's function fingerprints: `undo_budget_change` md5 `22ffe11d…`, `restore_budget_version` md5 `afc6833b…`
5. **Before/after checks on the day:**
   - Record each budget's `md5(state::text)` and the row counts just before applying, then again after. The migration changes no data, so they must be identical.
   - Confirm `has_function_privilege` for anon (false) and authenticated (true) on both functions.

## 5. Before release: blockers and limitations

**Blockers. Each needs your separate approval; none has been done:**
1. **Recovery evidence** (4.5): needed before any database change.
2. **Database migration** `undo_keeps_format` (4.1): it must be applied **before** the Pages release (4.2). Until then, the 13C.3 app never offers the risky Undo and re-marks such budgets as format 5 on load, but older cached apps still could offer it.
3. **Edge Function redeploy** (4.3): without it, format-5 households' reminders are skipped, safely.
4. **Pages release** (merge): on your "go", after 1–3.

**Limitations:**
- **Not tested on a real iPhone or Android phone.** Screenshots and layout checks were in desktop Chromium at phone sizes.
- **"Duplicate name" (unchanged rule):** two accounts with the same name (for example two "KiwiSaver") still show this chip, because goals find accounts by name. New items get a different suggested name ("KiwiSaver 2") so this doesn't happen by accident.
- **Formats only go up.** Picking a category such as Term deposit on an existing account moves the budget to format 5, even if you change it back. That's the agreed lazy upgrade: it never goes down.
- **Estimate switch:** offered for investments, KiwiSaver, property and other assets, not for bank accounts or debts.
- **Dates use the device's own format** (for example 15/10/2026 on an NZ phone). The screenshots show US order because the test browser is set to US English.
- **Backups:** a JSON backup is the in-memory budget, as before. Backups from this version are named `_v5_` when the budget is format 5. Older versions of the app refuse to import them, with a clear message.

## 6. Draft PR

Draft PR (not merged): https://github.com/JayJett/my-budget/pull/49. The Stage A design stays documented in https://github.com/JayJett/my-budget/pull/48.
