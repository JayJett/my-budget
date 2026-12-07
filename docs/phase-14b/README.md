# Phase 14B: Indigo Expressive, shared foundations

14B builds the groundwork for the approved 14A.1 design (`docs/phase-14a/REVISION-14A1.md` on the design PR). **The pages themselves are not rebuilt.** Budget, Home, Goals, Expenses and Wealth come in 14C–14E.

**What you'll notice:** one round **+** button, at the right-hand end of the tab bar, replaces the scattered "+ Add" buttons. Everything else looks the same.

**What hasn't changed:**
- no database or Edge Function changes
- no deploy
- no change to any calculation

All test data is the synthetic "RICH" household from the test fixtures.

## What changed, component by component

| Component | File | What it does |
|---|---|---|
| **The + button** | `js/ui/fab.js` (new), `index.html`, `css/indigo.css` | One 54 px circle with a plus and no text. It sits in its own space at the right-hand end of the tab bar, in the same place on every tab and inside the safe area, so it **never covers anything on the page** at any scroll position. Its name for screen readers says what it adds. It reuses the data hooks the old buttons had (`data-acc-new`, `data-sp-new`, `data-goal-new`, `data-nw-new`), so the existing create logic runs unchanged. |
| **Home Quick Add** | `js/ui/fab.js` | On Home the + opens a short menu: Expense, Goal, Allocation, Asset or debt. Each item goes to its tab and starts that tab's create flow. Keyboard: arrow keys, Home and End move through the items; Escape closes and returns focus to the +; tapping outside closes it. The + turns into × while the menu is open. |
| **Where the + shows** | `js/ui/fab.js` | **Shown** on Home, Budget, Expenses, Goals and Wealth → Accounts. **Hidden** for viewers, in reorder mode, in the setup guide, when signed out, and on Wealth → Investments and History. A hidden + carries no create hook. It updates after every render, including after switching household. |
| **Space for the +** | `css/indigo.css`, `js/ui/fab.js` | The tab bar keeps a space for the + on its right whenever you can add things. The space stays on Investments, History and in reorder mode (where the + is hidden), so the tabs never shift between screens. Viewers have no + and no space. At 320 px every tab label still fits on one line and every tab is still at least 44 px wide, the minimum tap size (the narrowest is 48 px with the 54 px +). The tab bar's real height is measured, so the + stays centred in it when larger text makes the bar taller, and pages scroll their last row clear of the bar. There is no hide-on-scroll and no expand or collapse. |
| **Sheet names** | `js/ui/sheet-a11y.js` (new), `index.html` | All sheets share one dialog, which screen readers used to call "Settings". It now takes its name from the heading on show. The confirm dialog is named by its title. |
| **Focus** | `js/ui/fab.js` | When a sheet opened from the + closes, focus returns to the +. Each flow keeps its own starting focus, unchanged (for example the name field for a new allocation, expense or goal). |
| **New items aren't saved until you use them** | `js/ui/budget-sheets.js` | Pressing + for an allocation, expense or goal opens a new, blank item that is **not saved until you type or choose something**. Closing it blank (Done, ×, Escape, after any pause) leaves nothing: no blank item, no save, no history entry, no Undo step. See "Cancelling a new allocation" below. |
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

## Cancelling a new allocation

**What happened before (the same with the old "+ Add allocation" button, so it predates 14B):**
1. Pressing add put a blank allocation into the budget and scheduled a save straight away. Saves wait 0.8 s, so if the sheet stayed open longer than that, which is almost always, the blank allocation was written to the database as "added an allocation".
2. Closing the sheet blank removed it again, which was a second saved change.

So nothing blank was *left*, but there were two side effects:
- The household's History showed "added" and then "removed".
- Anyone else in the household saw a blank allocation appear for a moment.

From reading the Undo code, there's a further consequence I did not test on the old code: your Undo button held both steps, so pressing Undo would undo the removal and bring the blank allocation back.

**Now:**
- A new allocation, expense or goal is on screen only until you type or choose something in it.
- Your first real edit saves it, exactly like any other edit. Intentional saves and Undo work as before: Undo removes a new allocation in one step.
- Closing it blank removes it without any save. If something was saved in the meantime (you typed a name and then cleared it), the removal is saved too, so the stored budget never keeps a blank item.
- If another household member's change arrives while your new item is open and still blank, the item stays open and isn't lost.
- Add asset or debt already worked this way (nothing is saved until Add) and is unchanged.

## Tests

| Suite | Result |
|---|---|
| Unit (`npm test`) | 419 / 419 pass |
| Browser (`npm run test:browser`) | 433 / 433 pass |
| Database (`npm run test:sql`, local throwaway Postgres) | 124 / 124 pass |

### New browser tests (`tests/browser/phase14b.test.js`)
- **One + per tab:** a circle, no visible text, the right name on each tab, the same position on all five tabs, inside the tab bar and not over any tab. Hidden on Investments and History.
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
- **Positioning:** checked at 320, 375, 390 and 430 px, at 320 and 390 px with text at 130%, and at 768 and 1280 px. On each of the five tabs, with every collapsible section opened, at the **top, middle and bottom** of the page: the + is inside the tab bar and not over a tab, and no visible button, link, amount, row, heading or paragraph is under it. At the bottom, the end of each page clears the tab bar. Nothing scrolls sideways.
- **Cancelling a new item:**
  - Budget, + then close or Escape after a 1.5 s pause: no save at any point, nothing stored, no blank row on screen or in memory, nothing to undo, and nothing after a reload. **This test fails on the previous code**, which saved the blank allocation.
  - Typing a name and clearing it before closing: the name was saved as a real edit, so the removal is saved too, and nothing blank is left.
  - An intentional add is saved, and Undo removes it again.
  - Someone else saving while a new allocation is open: their change and yours are both kept, and the sheet stays open.
  - Expenses and Goals: + then close without typing saves nothing, and the saved budget is byte-for-byte unchanged.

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
- **320 px and 390 px, top of each tab (the resting view):** `320-top-{home,budget,spending,goals,networth}.png`, `390-top-…png`. The + sits in the tab bar and covers nothing.
