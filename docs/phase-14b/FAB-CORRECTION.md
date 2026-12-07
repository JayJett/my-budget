# Phase 14B correction: the + floats above the tab bar

After the 14B merge, the round + sat inside the bottom navigation as a sixth item, so the five tabs became narrower and uneven. That doesn't match the approved 14A.1 design. This correction puts it back.

## What changed

| | Before (14B) | Now |
|---|---|---|
| Tabs | Five tabs squeezed to make room for the + | **Exactly five tabs, evenly spread** across the whole bar |
| The + | Inside the bar, as a sixth item | **Floating just above the bar's bottom-right corner**, separate from the navigation (as in the 14A.1 mockups) |
| Size | 54 px | 56 px circle, plus icon only, no words, no expanding label, no hide-on-scroll |
| iPhone safe areas | Respected | Respected: the bar's measured height already includes the home-indicator area, and the + sits 14 px above it |
| Colour | Household accent | Household accent (unchanged) |
| Page clearance | Clears the bar | Every page scrolls far enough that its last row clears both the bar **and** the + |
| Home Quick Add | Menu above the bar | **Compact menu directly above the +** (224 px wide, four 48 px items), right edge lined up with the +. The + turns into an × while it's open |

Nothing else changed: the same create flows, permission checks (viewers, reorder mode, setup, Investments and History have no +), keyboard support and focus return. No financial logic or data changes.

**Floating means the + can sit over part of a row while you scroll**, as in the approved design. Nothing stays stuck under it: the tests scroll every tab to its end, at every width, and check that nothing you can read or tap is under the + or the bar.

## Files

- `css/indigo.css`: the + and the Quick Add menu float above the bar. The rule that reserved space in the bar is removed, and page bottom padding now includes the +.
- `js/ui/fab.js`: comments only.
- `tests/browser/phase14b.test.js`:
  - the + is above the bar, at its right-hand corner, and not part of the navigation
  - exactly five tabs, with even widths at normal text size and each at least 44 px
  - the menu is compact and directly above the +
  - the end of each page clears the + and the bar, at 320, 375, 390, 430, larger text, tablet and desktop
  - screenshots at 320 and 390, light and dark

## Screenshots (`shots-float/`)

Real browser (Chromium) with synthetic test data:
- `{320,390}-{home,budget,spending,goals,networth}-{light,dark}.png`: each tab with the + floating above the five-tab bar.
- `{320,390}-quickadd-{light,dark}.png`: Home with Quick Add open.

These are browser screenshots, not a real iPhone.
