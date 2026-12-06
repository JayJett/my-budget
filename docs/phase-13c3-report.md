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
| Unit, NZ time | `TZ=Pacific/Auckland npm test` | **409 passed, 0 failed** |
| Unit, UTC | `TZ=UTC npm test` | **409 passed, 0 failed** |
| Database (local Postgres) | `npm run test:sql` | **122 passed, 0 failed** |
| Browser (Chromium), whole suite | `npm run test:browser` | **FINAL_BROWSER** |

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

## 4. Before release: blockers and limitations

**Blockers. Each needs your separate approval; none has been done:**

1. **Undo and Restore can lower the format (database migration not applied).**
   - **The gap:** today's `undo_budget_change` and `restore_budget_version` don't go through the format guard. So an Undo of the save that added the first property sets the budget back to format 4, while format-5 data from later edits is still there.
   - **Already handled in the app:**
     - It never offers Undo for that save. Undo on the history list is hidden, and a toast explains why.
     - It re-marks such a budget as 5 when it loads.
   - **Not covered until the migration is applied:** an older app could open that budget in the meantime. That hasn't been tested.
   - **The full fix** is `supabase/migrations/20261207001300_undo_keeps_format.sql`, written and tested locally (see the SQL tests above) but **not applied**. As the brief requires, it stays blocked until production recovery has been independently verified and you approve it.
2. **The reminders function needs redeploying.**
   - The deployed `send-reminders` Edge Function has the old model. For a household on format 5 it stops at the format check, so reminders for that household are **skipped** (safely: nothing is sent wrongly, other households are unaffected).
   - The updated copy is in the repo (`supabase/functions/send-reminders/model/`). Redeploying it is a production change that needs your OK.
3. **Releasing the app** (merging, then the GitHub Pages deploy) needs your "go". The app itself needs no database migration.

**Limitations:**
- **Not tested on a real iPhone or Android phone.** Screenshots and layout checks were in desktop Chromium at phone sizes.
- **"Duplicate name" (unchanged rule):** two accounts with the same name (for example two "KiwiSaver") still show this chip, because goals find accounts by name. New items get a different suggested name ("KiwiSaver 2") so this doesn't happen by accident.
- **Formats only go up.** Picking a category such as Term deposit on an existing account moves the budget to format 5, even if you change it back. That's the agreed lazy upgrade: it never goes down.
- **Estimate switch:** offered for investments, KiwiSaver, property and other assets, not for bank accounts or debts.
- **Dates use the device's own format** (for example 15/10/2026 on an NZ phone). The screenshots show US order because the test browser is set to US English.
- **Backups:** a JSON backup is the in-memory budget, as before. Backups from this version are named `_v5_` when the budget is format 5. Older versions of the app refuse to import them, with a clear message.

## 5. Draft PR

PR_LINK
