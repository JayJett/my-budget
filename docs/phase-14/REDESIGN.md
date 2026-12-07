# Phase 14: the expressive redesign

All five tabs restyled to the approved **14A.1 mockups** (draft PR #50), in one change. Same numbers, same flows and same data. Only how things look and where they sit has changed.

This branch is built on the **+ correction** (PR #52). Its diff includes that commit until #52 is merged.

## What each tab looks like now

| Tab | Now |
|---|---|
| **Home** | A smaller payday ring with the amount, whose pay and the date in the middle. One line of planning progress (“$2,232 planned · $168 unplanned”). One **Plan payday** button. Other paydays as short rows with name, date and amount. Alerts only when something needs doing (a shortfall, expenses to finish, pay still to plan). No greeting and no “all good” rows. |
| **Budget** | Big household pay figure, then a **proportional bar**: joint allocations first, then each person, in each allocation’s own colour. Unplanned money shows as a hatched gap, with “$294 unplanned” and Assign links under it. Tapping a segment or a row selects it and opens the allocation sheet. The sheet starts with a summary: the amount, its share of pay and a bar showing who puts in what. Lists are grouped Joint / each person with totals. Rebalance and Assign are the same flows as before. |
| **Expenses** | The recurring total, big, then a coverage bar (“of $1,842 set aside · $125.54 not yet assigned”). Short warnings only for a yearly bill that’s behind (“Car rego is behind by $16 · Fix”). Grouped lists with each bill’s own amount and how often (“$525 /wk”, “$180 /mo”). Create and edit are unchanged. |
| **Goals** | A **featured goal** (big %, bar and amount), then a two-column pastel **mosaic** of tiles. Avatars show whose goal it is, and screen readers hear the names. Reached goals go in a short list underneath. Contributions, earmarks and completion are worked out exactly as before. |
| **Wealth** | Net worth as one figure. **Own vs owe** bars drawn to scale (own split by group colour). “Includes $794,000 of estimated values” is said plainly. Flat groups with a coloured dot and a total. The equity bar sits under the home. Underline tabs for Accounts / Investments / History. Every 13C.3 feature, warning and sheet is unchanged. |

**Everywhere:**
- one stylesheet: `css/expressive.css`, loaded after the existing styles
- a consistent floating +
- light and dark modes
- household and person colours kept
- “good” uses the household accent (no separate green, as since 13A)
- subtle motion only, with reduced motion respected
- works from 320 px to desktop: on wide screens, Expenses puts its summary beside the list and Goals uses a wider single column

## What did not change
- **No financial or model code**: nothing in `js/model/`.
- **No database, schema, migration or Edge Function changes**: nothing in `supabase/`. No production changes.
- All of these are untouched:
  - payday calculations
  - allocation data and splits
  - solo / couple behaviour
  - household isolation
  - goal balances and earmarks
  - expense frequencies
  - Wealth format 5
  - Undo / Restore
  - offline sync
  - permissions (viewers still can’t change anything)
  - reminders
  - existing user data
- Every Add action is still on the +. Home Quick Add offers Expense, Goal, Allocation, and Asset or debt.

## Tests (run on this branch)

| Suite | Result |
|---|---|
| Unit (`npm test`) | **419 / 419 pass** |
| Database (`npm run test:sql`, local test database) | **124 / 124 pass** |
| Browser (`npm run test:browser`, Chromium, fake Supabase, synthetic data) | **442 / 443** on the full run; the one failure was a timing check in a new test, fixed and re-run green three times in a row (8 / 8) |

**New: `tests/browser/phase14.test.js`.** It uses a fully populated synthetic couple (“Aroha & Sam”: 8 allocations, 9 expenses, 6 goals, 12 accounts including a home and its mortgage) and checks:
- **Home:** ring, amount, date, planning line, one Plan payday that opens the plan.
- **Budget:** the bar has segments, picking one selects it and opens its sheet, and the sheet’s per-person bar fills. Closing clears the selection. A thin segment is still easy to hit (a tap target of at least 44 px).
- **Expenses:** total, coverage bar, groups, “$525 /wk”, and editing still opens the expense.
- **Goals:** one featured goal, two columns, the reached list, owners shown, and saved amounts unchanged.
- **Wealth:** net worth **$404,340**, own/owe bars to scale, the estimates line, equity **$267,600**, and debts still marked owed.
- **Add paths:** the Quick Add items, and each tab’s + names what it adds.
- **Layout:** no sideways scrolling at 320 px, at 320 px with larger text, or on desktop.
- **Screenshots:** see below.

**Older tests updated.** Some older browser tests checked the previous layout or wording, so they were updated to the new design. Each change is commented in the test. The main ones:
- Home’s greeting and the “Pay fully allocated” / “Expenses are covered” rows are gone. Home now shows only what needs attention, and its alerts open the fix directly.
- The action is now “Plan payday” (was “Open Payday Playbook”).
- Later paydays now show their amount, as in the mockup.
- Goals are one mosaic, not lists with headings. Ownership is checked through the named avatars instead.
- The period switch sits under the page title.
- Shorter labels: “not yet assigned”, “$X saved”.
- Tap-size checks exempt the Budget bar’s thin segments. The bar gives every segment a 44 px target, and the new tests check this.
- The “no old green” check exempts goal tiles’ pastel colours, which come from the approved 14A.1 palette.

**Real problems the tests caught, and fixed:**
- The Week / Fortnight / Month switch had shrunk below a comfortable tap size. It’s back to 44 px.
- The allocation sheet’s big figure caused sideways scrolling with very large text. It now scales to the screen.
- The new success colour was a green. It now uses the household accent, like the rest of the app.
- On GitHub's test machines (which use a wider stand-in font), the Wealth tabs didn't wrap at 320 px with large text. The page got wider than the screen and the phone browser zoomed out. Now nothing on any tab widens the page at 320 px with 150% text and a wider font:
  - the Wealth tabs and page titles wrap onto a second line
  - the period switch, goal tiles and the payday ring scale to fit
  - the bottom tab bar's labels stop growing at a size that fits (this one was already on the live app)

  A new test checks this on every tab.

## Screenshots (`shots/`)
Real browser (Chromium), synthetic household, not a real iPhone:
- `{320,390}-{home,budget,spending,goals,networth}-{light,dark}.png`: the top of each tab
- `{320,390}-{tab}-end-{light,dark}.png`: the end of each tab after scrolling (the + and the tab bar stay put, nothing stuck under them)
- `{320,390}-budget-sheet-{light,dark}.png`: the allocation detail sheet
- `{320,390}-goals-mosaic-{light,dark}.png`: the Goals mosaic

## Known limits and blockers
- **No genuine blockers.**
- Not tested on a real iPhone or Android phone, only in Chromium’s phone emulation.
- Home shows the *next payday’s* unplanned amount under the ring, and the household’s total in “Pay still to allocate” when someone else also has unplanned pay. These are different figures, but they can look similar at a glance.
