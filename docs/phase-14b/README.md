# Phase 14B: Indigo Expressive, shared foundations

14B builds the groundwork for the approved 14A.1 design (`docs/phase-14a/REVISION-14A1.md` on the design PR). **The pages themselves are not rebuilt.** Budget, Home, Goals, Expenses and Wealth come in 14C–14E.

**What you'll notice:** one round **+** button replaces the scattered "+ Add" buttons. Everything else looks the same.

**What hasn't changed:**
- no database or Edge Function changes
- no deploy
- no change to any calculation

All test data is the synthetic "RICH" household from the test fixtures.

## What changed, component by component

| Component | File | What it does |
|---|---|---|
| **The + button** | `js/ui/fab.js` (new), `index.html`, `css/indigo.css` | One 58 px circle with a plus and no text. It sits in the same place on every tab that has it, 18 px above the tab bar and inside the safe area. Its name for screen readers says what it adds. It reuses the data hooks the old buttons had (`data-acc-new`, `data-sp-new`, `data-goal-new`, `data-nw-new`), so the existing create logic runs unchanged. |
| **Home Quick Add** | `js/ui/fab.js` | On Home the + opens a short menu: Expense, Goal, Allocation, Asset or debt. Each item goes to its tab and starts that tab's create flow. Keyboard: arrow keys, Home and End move through the items; Escape closes and returns focus to the +; tapping outside closes it. The + turns into × while the menu is open. |
| **Where the + shows** | `js/ui/fab.js` | **Shown** on Home, Budget, Expenses, Goals and Wealth → Accounts. **Hidden** for viewers, in reorder mode, in the setup guide, when signed out, and on Wealth → Investments and History. A hidden + carries no create hook. It updates after every render, including after switching household. |
| **Clearance** | `css/indigo.css`, `js/ui/fab.js` | The tab bar's real height is measured, so it is still right when larger text makes the bar taller. Pages get bottom padding of tab bar + + + gaps, so the last row, amount or button always scrolls clear. There is no hide-on-scroll and no expand or collapse. |
| **Sheet names** | `js/ui/sheet-a11y.js` (new), `index.html` | All sheets share one dialog, which screen readers used to call "Settings". It now takes its name from the heading on show. The confirm dialog is named by its title. |
| **Focus** | `js/ui/fab.js` | When a sheet opened from the + closes, focus returns to the +. Each flow keeps its own starting focus, unchanged (for example the name field for a new allocation, expense or goal). |
| **Pop-up position** | `js/ui/dom.js` | On wider screens a menu opens above its button when there's no room below. Without this, the "Which pot?" menu opened off-screen under the +. Phones already used a bottom sheet. |
| **Investments empty state** | `js/ui/views/invest.js`, `css/indigo.css` | A new "Add an investment account" button opens Add asset or debt at Investments and KiwiSaver. Before, this screen was a dead end. |
| **Tokens** | `css/indigo.css` (`--mx-*`) | The 14A.1 palette, light and dark: canvas, ink, lines, the joint / Aroha / Sam hue families, goal pastels, and warn and good. Also the type scale (figures at weight 650 with tabular digits), spacing, radii, target size and motion timing. |
| **Primitives** | `js/ui/primitives.js` (new), `css/indigo.css` (`.mx-*`), `tests/primitives.test.js` (new) | `widths()` gives exact proportional widths, with no padding. `hitIndex()` lets you select a small segment by tapping near it, without drawing it bigger. `bar()` draws the proportional bar with an open, hatched remainder and selection dimming. `ring()` draws a ring with a visible gap for unplanned money. `pct()` never shows 100% early. There are also row and group (list-as-legend), focus, hover and pressed styles, and a reduced-motion version of each. Not used by any page yet; 14C–14E adopt them. |
| **Tour** | `js/ui/tour.js` | The Goals tour's "Adding a goal" stop now points at the +. The Budget tour text mentions the + instead of "Add allocation". |

## Every entry point that changed

| Before | Now | Test |
|---|---|---|
| Budget "+ Add allocation" (`.b-add`) | **+** on Budget → new allocation sheet | `phase14b` Budget, `phase10a`, `budget-ui` |
| Expenses page head "+ Add expense" | **+** on Expenses → expense sheet (starts as Flexible, like before) | `phase14b` Expenses, `spending-ui`, `smoke` |
| Expenses "+" per type (Fixed, Flexible, Yearly) | **+**, with the type chosen in the sheet | `spending-ui` (adds a Fixed expense through the +) |
| Goals page head "+ Add goal" | **+** on Goals → "Where should the money come from?" when there's more than one pot, otherwise the goal sheet | `phase14b` Goals, `goals-ui` |
| Goals "+" per group | **+** → the same pot question | `goals-ui` (picks a pot) |
| Wealth "+ Add" (`.add-row`) | **+** on Wealth → Accounts → Add asset or debt | `phase14b` Wealth, `networth-ui`, `wealth-ui` |
| Wealth "+" per group (×5) | **+** → asset or liability → category tiles | `networth-ui` (liability path), `wealth-ui` |
| Investments empty state (no button) | **New** "Add an investment account" | `phase14b` Investments |
| Home insight shortcuts ("Create a savings goal", "Add an expense", …) | Unchanged links. They now press the + when the old button is gone. | `phase14b` Quick Add, existing Home tests |
| — | **New** Home Quick Add menu | `phase14b` Quick Add |

**Kept on purpose:**
- Expenses "Choose suggested expenses", which adds several at once
- the empty-state starts: "Add a goal", "+ Add an account", "Choose from common expenses"
- "Set up emergency fund"
- "+ Add a person" in Pay details
- History "Save snapshot"
- Rebalance, Fill and Reorder

## Tests

| Suite | Result |
|---|---|
| Unit (`npm test`) | 419 / 419 pass |
| Browser (`npm run test:browser`) | 428 / 428 pass |
| Database (`npm run test:sql`, local throwaway Postgres) | 124 / 124 pass |

### New browser tests (`tests/browser/phase14b.test.js`)
- **One + per tab:** a circle at least 56 px, no visible text, the right name on each tab, the same position on all five tabs, above the tab bar. Hidden on Investments and History.
- **Old buttons gone:** none of the old inline add buttons remain, and "Choose suggested expenses" stays.
- **Each create path through the +:**
  - Budget: the allocation is saved, the sheet is named by its title, and focus returns to the +.
  - Expenses: starts as Flexible; Escape leaves nothing; focus returns.
  - Goals: the pot question, then the goal sheet.
  - Wealth: Add asset or debt opens and nothing is saved on cancel; focus returns.
  - Investments: the empty-state button opens Add asset or debt.
- **Home Quick Add:** four labelled items, each at least 48 px. Focus moves in; arrow keys, End and wrap-around work; Escape returns focus to the +; tapping outside closes it. Each item reaches its flow.
- **Viewers:** no + on any tab.
- **Reorder mode:** no + until Done.
- **Household switching:** the + hides in a view-only household and comes back in your own.
- **Sheet names:** a sheet's accessible name equals its visible title, and different sheets get different names.
- **Positioning:** checked at 320, 375, 390 and 430 px, at 320 and 390 px with text at 130%, and at 768 and 1280 px. On each of the five tabs, with every collapsible section opened and scrolled to the bottom, no button, link, amount, row, heading or paragraph sits under the + or the tab bar. The + is on screen and above the tab bar, and nothing scrolls sideways.

### Updated tests (selectors moved deliberately)
These tests now press the + where they used to press a removed button:
- `goals-ui`, `networth-ui`, `wealth-ui`, `spending-ui`, `phase10a`
- `phase9c2`: the empty-state check now asserts that the + doesn't cover "Choose suggested expenses".

The tests' assertions about what gets saved are unchanged.

### Not tested here
- **Real iPhone:** not tested. Safe areas and the home indicator are handled with `env(safe-area-inset-*)`, but that has not been checked on a device.
- **VoiceOver:** checked through the accessibility attributes only; I didn't run a screen reader.

## Screenshots (`docs/phase-14b/shots/`)
- **The + on each tab:** `fab-{home,budget,spending,goals,networth}-{light,dark}.png` (390 px)
- **Home Quick Add open:** `quickadd-{light,dark}.png`
- **A create flow opened from the +:**
  - `goal-from-fab.png` (Goals → which pot → goal sheet)
  - `wealth-add-from-fab.png` (Add asset or debt)
- **Known, by design:** at the top of a page the + can sit over the right end of a row (for example a Budget amount) until you scroll. Nothing stays under it: the positioning tests scroll every tab to the bottom and check that every row, amount and button clears the +.
- **320 px, scrolled to the bottom of each tab:** `320-bottom-{home,budget,spending,goals,networth}.png`
