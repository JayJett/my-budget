# Phase 13C.3 Stage A: Assets and liabilities, architecture and design

**Status: proposal for approval. Nothing here is implemented.**
- No app code, database, Edge Function or secret was changed.
- Production was only read once, to list which migrations it has.
- Every name and figure below is synthetic.

Mock-ups: `docs/phase-13c3/mockups.html`.
- Screenshots: `mock-a-*.png`, `mock-b-*.png`, `mock-desktop-*.png` (light and dark).
- Today's screen, for comparison: `current-*.png`.

---

## 1. Current data model (what the code actually does today)

### Where balances live
- **There is no accounts table.** Every Wealth account is a small record inside the household's budget. The budget is one JSON document in `budgets.state`.
- The records are at `state.nw.accounts`, stored as an object keyed by id (`js/model/schema.js`, `toStored`/`fromStored`). Each record looks like this:
  ```
  { id, name, type, balance, owner, pos, icon?, colour? }
  ```
- **`type`** is one of five strings: `Operating` (shown as "Everyday"), `Savings`, `Investment`, `Super` (KiwiSaver) and `Debt`.
- **`balance`** is a plain number, or `null` when it hasn't been entered. Debts are entered as positive amounts.
- `state.nw.reviewed` is one "last reviewed" date for the whole list.
- **Saving:** each change is sent as a small set of edits (`js/sync/ops.js`, the `apply_budget_ops` function in the database). Two people editing different accounts never overwrite each other.

**What this means for the plan: new kinds of asset and liability need no database migration.** They are new values and optional fields inside the same JSON document. This was checked against the code and the SQL. Nothing in the database looks inside `nw.accounts`; the snapshot function copies the whole `nw` object as it is.

### How each area uses accounts today

| Area | Today | Change needed? |
|---|---|---|
| Net worth (`calc.js` `C.nw`) | Adds up the five types by name. Assets = Everyday + Savings + Investment + Super; net = assets − Debt. **Any other type is shown under "Other" on the page but left out of every total, without saying so.** | **Yes:** one classification table, new types counted, anything uncounted is said so |
| Ownership | `owner` is a person's id, or `null` for "Shared". The edit sheet says "Just a label: it doesn't change any totals". There is only a household total; there is no personal net worth view. | No change to the rules (see decision D4) |
| Goal money ("earmarked") | A goal points at a **Savings** account **by name**. Its Saved amount is shown as part of that balance, never added on top. | No |
| Investment forecast (`C.inv`) | Starts from the total of **Investment** accounts only. KiwiSaver, savings and debt aren't included. | No (see §6) |
| Payday destinations (`payday.js`) | Money can go to Everyday, Savings or Investment accounts. A link is by account id. | Only to leave out term deposits (see §7) |
| Snapshots (`snapshots.js`, SQL `_snapshot_data`) | Each month stores `{people, nw, goals}`. Totals are worked out with the same five-type rule. **The snapshot doesn't store the budget's format number.** | Only the code that adds up totals; stored snapshots stay as they are |
| Progress compare | Rows for Net worth, Cash, Investments, KiwiSaver/super and Debt, plus each Savings account | Add Property and Other assets rows, only when they're used |
| Setup step 4 (`setup.js`) | Three sections: bank (Everyday, Savings), invest (Investment, Super) and debts (Debt). Recurring repayments are already kept apart from debt: the mortgage bill has the note "What you still owe… goes in Debts". | Small (see §8, decision D5) |
| Editing and deleting | A sheet with a five-option type picker. Deleting warns when a goal uses the account. | Yes: the new Add flow and categories |
| Export and backup | The CSV lists name, type, balance and earmark. The JSON backup is the whole budget. Importing a newer-format file is refused (13C.2). | CSV gets new columns. The backup file is named by its format. |
| History, Undo and Restore (4B) | Done by the database functions `undo_budget_change` and `restore_budget_version`. | No code change; tested around the format upgrade (§5) |
| Format guard (13C.2) | The app understands formats up to `VERSION = 4`. A newer budget is never read, converted or saved, and the app asks you to update. **The database guard is live in production**: migration `budget_format_guard` is listed (read-only check, 6 Dec 2026). It refuses saves from older apps and never lets the format go down. | Used as designed: a new format, **5** |

### Problems found in passing (existing behaviour)
1. **Unknown types are silently left out of net worth.** For example, a type changed by hand in an imported file. The new design counts every known type, and marks anything it can't count.
2. **Totals add up decimals as they are** (2450.5 + …). Inputs aren't rounded to cents. That's harmless at today's sizes, but with $780,000 properties next to $3.18 balances, totals should be added up in whole cents.
3. **Goals find their savings account by name**, so two accounts with the same name confuse them. The app already warns about this. It's out of scope and left as is.

---

## 2. Proposed classification

**Principle: keep the five existing types exactly as they are, add two new asset types, and use an optional `kind` for the finer category.** There is one calculation engine; `kind` only changes the label, the icon, the form and a few rules (like which accounts can receive pay).

| You choose (Add flow) | Stored `type` | Stored `kind` | Counts as | Group on screen |
|---|---|---|---|---|
| Everyday | `Operating` | (none) | asset | Cash and savings |
| Savings | `Savings` | (none) | asset | Cash and savings |
| Term deposit | `Savings` | `term` | asset | Cash and savings |
| Shares and ETFs | `Investment` | (none) | asset | Investments and KiwiSaver |
| Managed fund | `Investment` | `fund` | asset | Investments and KiwiSaver |
| KiwiSaver or super | `Super` | (none) | asset | Investments and KiwiSaver |
| Home | **`Property`** | `home` | asset | Property |
| Investment property | **`Property`** | `rental` | asset | Property |
| Vehicle | **`Asset`** | `vehicle` | asset | Other assets |
| Business | **`Asset`** | `business` | asset | Other assets |
| Other asset | **`Asset`** | (none) | asset | Other assets |
| Home mortgage | `Debt` | `mortgage` | liability | Owed |
| Investment-property mortgage | `Debt` | `rentalMortgage` | liability | Owed |
| Student loan | `Debt` | `student` | liability | Owed |
| Personal loan | `Debt` | `personal` | liability | Owed |
| Credit card | `Debt` | `card` | liability | Owed |
| Vehicle finance | `Debt` | `vehicleFinance` | liability | Owed |
| Buy now, pay later | `Debt` | `bnpl` | liability | Owed |
| Other debt | `Debt` | (none) | liability | Owed |

- **The most common choices store no `kind`** (Everyday, Savings, Shares, KiwiSaver, Other debt). So every existing account is already correctly classified, with nothing to convert. An existing debt shows as "Other debt" until you choose otherwise.
- **New optional fields on a record:**
  - `est: true`: the value is an estimate. On by default for Property and Other assets; can be switched off ("This is an exact amount").
  - `valued: "YYYY-MM-DD"`: when the value was last updated. Filled in with today's date when you change a Property or Other-asset value, and you can edit it. It's a date, never an amount.
  - `property: "<id>"`, **on a mortgage only**: the property it belongs to.
- **Nothing is ever filled in automatically**: no balance, valuation, kind or link. An existing debt named "Mortgage" stays an ordinary debt until you say otherwise.

---

## 3. Net worth calculation

One function in the model (`netWorth(accounts)`), used by the Wealth page, Home, Progress (snapshots), exports and insights:

```
for each account:
  side  = classOf(type)            // asset | liability | unknown
  value = balance blank? → not counted (shown "—", "Add a value") : round to cents
assets       = Σ asset values        (in whole cents)
liabilities  = Σ liability values    (in whole cents)
net worth    = assets − liabilities
also:  per-group totals, estimated total, count of items with no value, list of uncounted (unknown type)
```

- **No double-counting.** Each record is counted once, on one side. Property equity and goal earmarks are **derived figures**: they are shown, never added to totals.
- **Blank and zero are different.** $0 is a real value. A blank one is left out and named ("2 items have no value yet"), never guessed.
- **Estimates:** the hero says "Includes $794,000 of estimated values" only when there are any.
- **Rounding:** new entries are rounded to cents when typed. Totals are added up in whole cents, then shown with the existing money format. Stored balances are never rewritten.
- **Existing figures don't move.** The fields the app already reads (`C.nw.op`, `sav`, `inv`, `sup`, `debt`, `assets`, `net`) keep their meaning. The current baseline files (`nwgoals-baseline.json`, `budget-baseline.json`, `invest-baseline.json`) must still match to the cent. New fields are added beside them (`prop`, `other`, `est`, `blank`, `uncounted`).
- **Household total:** every record counts once, whoever it belongs to. A shared home is one record (owner "Shared"), so it can't be counted twice.
- **Snapshots:** the same function adds up old and new snapshots. Old snapshots have no Property or Other assets, so their totals are **identical** to today's; a test will prove this for every fixture. **Stored snapshots are never rewritten.**
- **Sensible limits:** amounts must be 0 or more and at most $100,000,000, to catch typos. Debts are entered positive ("We subtract it"). Any existing negative balance is left exactly as saved and added up as today: no reinterpretation.

---

## 4. Property and mortgage linking

- **A property is an asset; a mortgage is a liability; they stay separate records.** Each counts on its own side of the totals.
- **The link lives on the mortgage** (`property: <id>`):
  - A property can have **any number** of mortgages.
  - A mortgage links to **at most one** property.
  - Only Home and Investment-property mortgages offer the link.
- **Equity**, shown on the property row:
  - Value − Σ linked mortgage balances. It can be negative, and is shown as "−$12,000".
  - Shown only when the property has a value. A linked mortgage with no amount is noted ("1 mortgage has no amount yet"), not guessed.
  - It's a derived line, never an asset.
- **Unlinked mortgages and other debts** count in Owed as normal.
- **Multiple properties:** each has its own equity line.
- **Ownership:** the link doesn't need matching owners (a shared home with a loan in one name is fine). Owner is still a label.
- **Deleting a property:** its mortgages stay in Owed, now unlinked, and the confirm text says so. Deleting a mortgage leaves the property alone.
- **Broken links are ignored, never deleted automatically.** For example, someone deletes the property on another phone: the mortgage reads as unlinked, so a sync race can never silently wipe a field. The link is tidied only when someone edits that mortgage.
- **Repayments are not the balance.** The mortgage form says: "Your repayments are separate. If you'd like them in your plan, add them to your bills." Nothing is added to bills automatically.

---

## 5. Existing-data compatibility and format strategy

**Why a new format is needed.** An app from today (format 4) would show a Property in "Other" and **leave it out of net worth without saying so**. That's exactly what 13C.2's rule forbids. So budgets that use the new things must say format **5**.

**The proposal: format 5 only when it's needed ("lazy" upgrade).**
- The app learns to read and write format 5 (`VERSION = 5`).
- A budget stays at format 4 until it first holds something format 4 can't show correctly:
  - a Property or Other-asset record;
  - any `kind`, `est`, `valued` or `property` field.
- The change to 5 is part of **that same save**: one edit sets `version: 5` beside the new record. It never goes back down. The database already refuses lowering it.
- **Existing accounts are never converted.** No ids, owners, names, balances, positions, goal links, destinations or snapshots change. The upgrade is just the format number.

| Who | What happens |
|---|---|
| A household that never adds the new things | Stays format 4 forever. Every app version, old or new, keeps working exactly as today. |
| A household that adds a home | Goes to format 5 in the save that adds it. Apps from 13C.2 onwards that are still open on format 4 show "Time to update" and never save over it. Older cached apps (before 13C.2) are **refused by the database** (`mb_newer_format`), so they can't write to it either. |
| A stale tab, installed app or queued offline edit | Already handled by 13C.2. A queued draft records the format it was made in, and a format-4 draft is never sent to a format-5 budget. Tests will cover each case. |
| Undo or Restore across the upgrade | **Restore** to a moment before the home was added gives back a genuine format-4 budget (it had no new things then). **Undo** of the save that added the home removes the home and the "5" together. Undo of an earlier change keeps format 5. All of this is tested against the SQL functions. |
| Import a backup | A format-5 backup into a 13C.3 app: fine. Into an older app: refused (13C.2). A format-4 backup into a 13C.3 app: works as today. |

**Rolling back:**
- No database migration is needed, so there's nothing to undo in the database.
- If the app had to be rolled back after release, only households that already used the new things (format 5) would see "Time to update" until 13C.3 was put back. Their data stays intact.
- Lazy upgrade keeps that group as small as possible. The fix is to put the new version back ("fix forward"), never a data rewrite.

**Production recovery:**
- This plan needs **no production migration**, so it isn't blocked on recovery evidence.
- Releasing it is still a production change: budgets start saving format 5. That needs your separate "go" after Stage D, as always.

---

## 6. Investments and projections

- **The forecast stays exactly as it is:** Investment-type accounts only, meaning Shares/ETFs and Managed funds.
- **KiwiSaver** stays out, as today. Its growth depends on contributions the app doesn't model.
- **Term deposits** stay out: they are Savings, and their returns are fixed.
- **Property, vehicles, businesses and other assets** are **never** projected. No growth is assumed for anything without a reviewed assumption.
- **Recommendation:** keep it this way. A per-account "Include in forecast" switch could come later, as its own reviewed change.

## 7. Budgeting

- **Adding, editing or deleting an asset or liability never changes the payday plan.** Only the existing things feed it: allocations, bills and destinations.
- **Pay destinations** stay Everyday, Savings and Investment accounts. The one new rule: **term deposits are left out** (you can't usually pay into one). Properties, other assets and debts aren't destinations, as debts aren't today.
- **Explanations appear only where they're needed:**
  - Mortgage form: repayments go in bills.
  - Student loan form: "Repayments that come out of your pay automatically don't need to go in your bills" (NZ IRD deductions, like KiwiSaver).
  - The existing setup note about mortgage repayments stays.

## 8. Setup (onboarding) considerations

The risk today: someone adds a $500,000 mortgage in setup with no home, and sees a net worth of −$500,000.

**Recommended (small) changes to step 4:**
1. The Debts sheet gets a "What kind?" row: Mortgage, Student loan, Credit card, Car loan, Other. This sets the `kind`.
2. When **Mortgage** is chosen, it shows one optional field: **"Your home's estimated value"**. Filling it in also creates a linked Home. Leaving it blank creates nothing.
3. Everything else stays as it is: Bank and Investments sections, "I don't have any…" answers, the five steps, timing and validation.

Doing this makes the budget format 5 at setup (because of the `kind`), which is fine for new households.

**Alternative:** leave setup completely unchanged this phase, and point people to Wealth from the done screen (decision D5).

---

## 9. Mobile-first UI (see mock-ups)

**Wealth › Accounts** (`mock-a`, screens 1 and 1b)
- **Hero:** Net worth; Assets and Owed; and one small "Est. Includes $… of estimated values" line, only when relevant.
- **Groups**, each with its total, hidden when empty: Cash and savings · Investments and KiwiSaver · Property · Other assets · Owed.
- **Rows:** owner · category · detail (for example "$6,000 for goals" or "valued Oct 2026"). An "Est." tag on estimated values. Owed amounts in the existing debt colour, with "owed".
- **The property row** shows a quiet breakdown underneath:
  - a thin equity bar;
  - Value;
  - Mortgages (n), as −$…;
  - **Equity**.
- Each mortgage still appears **once**, in Owed, labelled with its property ("Mortgage · Our home").
- Review balances, the earmark breakdown and Reorder stay. "How it works" gets shorter. No new decorative cards.

**Add flow** (`mock-a` 2–3, `mock-b` 6)
- **Step 1:** "What would you like to add?" → **An asset** (Something you own) / **A liability** (Something you owe).
- **Step 2:** category tiles in plain groups (Money, Investments, Property, Other for assets; one grid for liabilities).
- **Step 3:** a short form for that category.

**Progressive disclosure** (`mock-b` 4–8)
- **Savings account:** Name, Balance (optional), Whose (shared households only), then Add. That's three taps plus typing. Icon and colour sit behind "Icon and colour".
- **Home:** Name, Estimated value, Valued (month, optional), Mortgage on this home (linked ones, plus "Link or add a mortgage").
- **Home mortgage:** Name, Amount owed, Which property? (optional), the repayments note.
- **Student loan:** Amount owed ("From myIR…"), Whose, the payroll note. Name, icon and colour are tucked away.

**Editing:** the same form in the existing sheet. The type picker becomes a "Category" row that opens the same tiles.

**Desktop** (`mock-desktop`): the hero sits in a left column, the list on the right, as the current layout already does at wide sizes.

**Style:**
- Indigo tokens, light and dark. Category colours come from the existing palette; never the accent and never green.
- Sheet entrance only, turned off by Reduce Motion (the device setting and the app's own).
- 44px+ targets, 16px+ inputs (no iPhone zoom), labelled fields, and amounts read out with "owed".

---

## 10. Test plan (Stages B–D)

**Unit tests (model, no browser)**
- **Classification:** every category maps to exactly one side and group. A kindless record keeps today's meaning. An unknown type is reported, not dropped silently.
- **Net worth for every scenario in the brief**, as synthetic budgets:
  - only an everyday account;
  - savings + KiwiSaver;
  - a student loan;
  - one home + mortgage;
  - an investor with 2 properties and 3 mortgages (one unlinked);
  - a couple with a shared home and personal debts;
  - zero and blank balances;
  - estimated valuations.
  
  Each has hand-checked totals, equity and estimated totals.
- **Cents:** 0.1 + 0.2-style sums, large values, and rounding on entry.
- **Links:** many mortgages to one property, a broken link ignored, delete-property behaviour, a kind change clearing the link.
- **Format:**
  - format 5 is required only when something new is used;
  - it never goes back down;
  - `normalise` is idempotent and keeps unknown fields;
  - a format-4 budget with no new things round-trips byte-for-byte.
- **Unchanged figures:** the current budget, Net worth/goals and invest baselines match to the cent. The forecast, earmarks and payday destinations are unchanged for existing data. Every existing snapshot fixture gives identical totals.
- **Snapshots and compare:** new rows appear only when used.
- **CSV export** columns.

**Database tests (disposable local Postgres, never production)**
- The format guard with format-5 budgets: format-4 and missing-format saves refused; format-5 saves allowed; never lowered.
- The upgrade save with history recorded.
- Undo and Restore on both sides of the upgrade.
- Snapshots copying the new fields.
- Household isolation and viewer read-only, unchanged.

**Browser tests (fake Supabase, synthetic households)**
- **Add flows:**
  - asset quick path, with a tap count;
  - home + mortgage link from either side;
  - liability categories;
  - editing (category change), deleting and recreating;
  - viewer can look but not change.
- **Existing households upgrading from the five types:** nothing moves; the format stays 4 until a new thing is added, then becomes 5 in one save.
- **Stale and offline:**
  - a second tab on format 4 shows "Time to update" when the budget becomes 5;
  - an offline add, then reconnect;
  - a queued format-4 draft against a format-5 budget is not sent;
  - a simulated old app's save is refused.
- **Household switching:** no figures leak between households. Ownership labels are correct.
- **Display:** Progress, Home and exports reflect the new totals.
- **Layout:** 320, 390, 430, tablet and desktop; light and dark; Reduce Motion; no sideways scroll; targets and labels; with Inter and fallback fonts.
- **Full regression:** unit (two time zones), SQL and the full browser suite.

**Limits stated up front:** Chromium only here. Real iPhone checks (Safari and the Home Screen app, keyboard, sheets) are listed for you after Stage D.

---

## 11. Risks and decisions for your approval

**Decisions** (my recommendation first)
- **D1. Lazy format upgrade:** budgets move to format 5 only when they first use something new. *Recommended.* The alternative is to upgrade every budget on first open, which is simpler code but makes any rollback affect everyone.
- **D2. Classification:** keep the 5 types, add `Property` and `Asset`, and use `kind` for the finer categories (§2). *Recommended.*
- **D3. Investment forecast unchanged:** Investment-type only; KiwiSaver, term deposits, property and other assets never projected (§6). *Recommended.*
- **D4. Ownership stays a label, with only the household total**, as today. *Recommended for this phase.* Option: add a simple "Everyone / Sam / Alex" filter showing only that person's own items, where shared items appear only under Everyone. No percentage splits of shared items.
- **D5. Setup step 4:** add the debt "What kind?" row plus an optional home value for mortgages (§8). *Recommended.* The alternative is no setup changes this phase.
- **D6. Term deposits aren't pay destinations** (§7). *Recommended.*
- **D7. Estimated values:** an "Est." tag, the hero line, a `valued` date filled in when the value changes, and an "Update value" hint on the row after 12 months. *Recommended.* The alternative drops the 12-month hint.
- **D8. Progress:** add Property and Other assets rows when used. Add one note when net worth jumps because something new was added ("Net worth now includes Our home, added in December"). *Recommended.*
- **D9. Limits:** amounts 0 to $100,000,000, rounded to cents when typed. *Recommended.*

**Risks**
1. **Old cached apps (before 13C.2)** can't save to a format-5 budget (the database refuses). Until they update, they may show wrong totals for it. That's acceptable and already the 13C.2 design.
2. **Snapshots don't record their format.** A 13C.2-era app never reaches Progress for a format-5 budget, because it stops at "Time to update", so it can't misread them. No database change is proposed. If you later want snapshots to carry the format, that would be a separate, approved migration.
3. **Net worth jumps** the month a home is added. That's handled by the D8 note.
4. **People may record repayments as debts, or the reverse.** Handled with short notes on the forms only. Nothing is moved automatically.
5. **Rollback** affects only format-5 households (§5).
6. **Name-based goal links** (existing) are untouched.

**Not in this phase:** interest, amortisation, repayment maths, bank connections, automatic valuations, per-account forecast switches and percentage ownership.

## 12. Milestones after approval
- **Stage B:** model and calculations: classification, the netWorth engine, links, lazy format 5, snapshot summaries, exports; with unit and SQL tests.
- **Stage C:** Wealth UI: Add flow, category forms, property equity, editing, the setup tweak (if D5); with browser tests.
- **Stage D:** full regression; real mobile and desktop screenshots, light and dark; report; draft PR.

Nothing will be merged or released without your "go".
