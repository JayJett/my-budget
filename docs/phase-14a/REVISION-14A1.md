# Phase 14A.1: less UI, more design

This replaces the visual direction in `README.md` (14A), which was not approved. It is still design only: **no app code, no data and no production changes.** The figures belong to the same made-up Aroha & Sam household and come from the app's own calculation engine.

| Folder | Contents |
|---|---|
| `compare-v2/` | **Current app, then 14A, then 14A.1**, for each tab, in light and dark |
| `shots-v2/` | 14A.1 screens: five tabs in light and dark, Home with the + menu open, the Budget selected sheet, full-length pages, and 320 px and 430 px checks |
| `mockups/v2.html` | The HTML mockups (`?s=budget&t=dark`), with `v2.css` and `v2.js` |
| `contrast-v2.md` | Contrast results for the new colours (all pass) |

## What went wrong in 14A
- It added colour on top of the same complexity: a hero, KPI tiles, chips, captions and an icon on every element.
- Several tabs showed the same figures twice. For example, Budget showed the bar and then a card per allocation, each with its % again. Wealth showed a net-worth hero and then a composition card.
- Every tab followed one template (title → gradient hero → tile grid → cards), so the five tabs looked like copies.
- The FAB carried text labels.

## Rules for 14A.1
1. **One answer per screen.** Each tab leads with the single thing it exists to answer, in large type, with one visual.
2. **The list is the legend.** Colours in a chart match the rows below it, so there are no separate legends, chips or captions.
3. **One progress treatment per object:** a ring, a bar or a big %, never several on one object.
4. **Words only where a visual can't carry the meaning.** That covers warnings, "planned" vs real, and estimates. Explanations move into the detail sheet.
5. **One surface style.** Content sits on the canvas, separated by space and thin lines. Filled surfaces are kept for the few things that should stand out: goals, a real shortfall, sheets and the FAB.
6. **Colour carries meaning, not decoration:**
   - Indigo shades mean joint money; teal means Aroha; coral means Sam.
   - Amber or orange means something needs attention.
   - The Goals tab is where colour is allowed to play.
7. **Each tab has its own composition:**
   - Home: a centred ring
   - Budget: a long proportional bar
   - Expenses: a total and a list
   - Goals: a mosaic
   - Wealth: a balance

## The FAB (icon-only)
- **Look:** a 58 px circle with a + only and no text, ever. It's the same size, colour and position on every tab where it appears: 20 px from the right edge and 18 px above the navigation, inside the safe area.
- **Screen readers:** it has a contextual name: "Add something" (Home), "Add allocation", "Add expense", "Add goal" and "Add asset or debt".
- **Where it appears:**

  | Tab | What + does |
  |---|---|
  | Home | Several possible actions, so it opens a short menu: **Expense · Goal · Allocation · Asset or debt**. The + rotates into ×. The menu has `role="menu"` and the button has `aria-expanded`. Escape or tapping outside closes it and returns focus to the +. |
  | Budget, Expenses, Goals, Wealth → Accounts | One action each, so it opens that tab's create sheet directly (same flows as in the 14A migration table, which still applies). |
  | Wealth → Investments and History | Not shown, because there's nothing to create there. |
  | Any tab, for viewers | Not shown. |
- **Content clearance:** each screen gets enough bottom padding that the last row scrolls clear of the +.
- **Known compromise:** at rest, the + can sit over a right-aligned amount until you scroll (seen at 320 px). In 14B, the + should hide briefly while the list scrolls and come back when scrolling stops.

## Each tab
For each tab: what's essential at a glance, what supports it, what moves behind a tap, what's removed, the new composition, why it's easier to take in, and whether everything is still reachable.

### Home
| | |
|---|---|
| Essential | Next payday: amount, who, date, how soon, and how much of it is planned |
| Supporting | Sam's payday (one row) and real problems from `C.issues` (one row each) |
| Behind a tap | Everything about the plan (Payday plan) and the details of each problem |
| Removed | Greeting · gradient hero · "93% of Aroha's pay has a job. This is a plan…" · the four KPI tiles (planned, unassigned, expenses, goals) · "Yearly bills coming up" · "Needs a look" heading |
| Repeated elsewhere | Planned and unassigned (Budget), expenses coverage (Expenses), goals saved (Goals) |

**Composition:** a large ring around the amount, whose fill is the share of the pay already planned. Then "93% planned", one button (**Plan payday**), and at most a few quiet rows.

**Why it's easier:** one number, one visual, one action. 26 words on the first screen instead of 74.

**Reachable:** Payday plan is the button. Each problem row opens its fix. Planned and unassigned figures are one tab away on Budget.

### Budget
| | |
|---|---|
| Essential | How this pay splits between Joint, Aroha and Sam, and what's unplanned |
| Supporting | Each allocation's amount, grouped by who it belongs to |
| Behind a tap | % of pay, who puts in what, what it covers, spare, Edit, Change amount (Rebalance) |
| Removed | Hero card · person chips · "Not assigned" panel with split · Joint/Aroha/Sam totals on the bracket row · eight allocation cards with icons, owner chips, % and notes · nested expense bar in the Bills card · "Where it goes / 8 allocations" heading · segmented period control (now a quiet "Fortnight ▾") |
| Repeated elsewhere | Expense coverage (Expenses tab and the Bills & spending sheet) |

**Composition:**
- Pay ($4,500), then **one 64 px bar** whose segment widths are exactly proportional.
  - There's no minimum width. Separators are drawn *inside* segments, so they don't add width.
  - The unplanned remainder is outlined and hatched.
- Group names sit under their spans.
- One line: "$294 unplanned · Assign".
- A plain list grouped Joint / Aroha / Sam. The coloured strip on each row is the legend.

**Selected:** tapping a segment or row dims everything else and opens the sheet (`shots-v2/budget-selected-*`). It shows:
- the amount, labelled "**planned** · 41% of pay"
- a two-part bar of who puts in (Aroha $960 / Sam $882)
- "Covers expenses $1,716.46" and "Spare $125.54"
- **Edit** and **Change amount** (Change amount opens Rebalance)

**Joint vs personal:** shown by hue family and by grouping, without extra labels.

**Planned vs actual:** Budget never shows a balance, and the sheet says "planned".

**Rebalance:** a single text button in the title row, plus Change amount in the sheet. It's discoverable without competing for attention.

**Why it's easier:** reading the bar left to right is the reading order; the colours match the list, so there's no legend to decode. 29 words instead of 63; 9 figures instead of 16.

**Reachable:**
- **Fill → "Assign".** The new "Assign" replaces today's Fill button and opens the same pop-up.
- **Pay details, the person sheet and "Add a person"** move into the last row, "Pay, fair split and money flow". **Fair split and money flow** are there too.
- **Payday plan:** its own row.
- **Period:** the "Fortnight ▾" control.
- **Reorder:** in the allocation sheet's ⋯ menu.

### Expenses
| | |
|---|---|
| Essential | What regular costs come to each fortnight, and whether the budget covers it |
| Supporting | Any real shortfall, then the costs grouped as Bills, Everyday and Yearly |
| Behind a tap | Per-fortnight conversions, set-aside progress, due-month status, notes, essential flag |
| Removed | Subtitle "Regular costs your plan pays for" · the four-colour type bar and its legend · "All covered" chip · filter chips · large yearly-bill progress tiles · per-fortnight figure on every row · row icons |
| Repeated elsewhere | The bills allocation itself (Budget) |

**Composition:**
- A total in large type and a single bar of used vs spare, labelled "of $1,842" and "$125.54 spare".
- A warm panel **only when something is actually short** ("Car rego is $16 behind · Fix").
- Then groups, each with a coloured name and its fortnight total. Rows show the cost as billed ("$525 /wk"), because that's what people recognise. The fortnight equivalent is in the sheet.

**Why it's easier:** one figure, one bar and three groups. Each row has one amount instead of two. 37 words instead of 79.

**Reachable:**
- **Add:** the + opens the category-first sheet. "Add several at once" (today's expense picker) is inside that sheet.
- **Yearly status:** each yearly row opens its sheet, and only real shortfalls are surfaced.
- **Essentials and the breakdown:** move to an "About these costs" row at the end.

### Goals (the expressive tab)
| | |
|---|---|
| Essential | Progress on the goal you care about most |
| Supporting | Every other goal's progress and target at a glance |
| Behind a tap | Deadline, status (on course / needs more), per-pay amount, who funds it, Kept in, earmark state |
| Removed | Segmented 20-square grid · deadline and status line on the featured card · "+$243 each fortnight" · status captions on every tile · ownership words (now initials) · the "Saved means…" footnote (moved to the sheet) |

**Composition:**
- A tall featured card in a soft lilac-to-pink gradient: name, the joint pair of initials, **84 px %**, one chunky bar, then "$3,400 saved" and "$8,000". A large faint outline icon gives it character.
- Below it, a two-column mosaic of pastel tiles in two heights:
  - **tall tiles** use a big % as their single progress treatment (Emergency fund, Bike)
  - **square tiles** use a ring with the goal's icon inside (House deposit, Camera)
  - every tile shows its name and saved of target in compact form ("$9.6k of $15k")
- A slim row for reached goals ("New couch $2,400 ✓").
- **Featured goal:** you choose it; the choice is stored on the device, as in 14A.

**Why it's easier:** each card has one way of showing progress, so you compare goals at a glance instead of reading them.

**Reachable:**
- **Add:** the + (with "Whose goal?" when there's more than one pot).
- **Edit, reorder and feature:** the goal sheet.
- **Combine pots:** unchanged.

### Wealth
| | |
|---|---|
| Essential | Net worth, and how much you own against what you owe |
| Supporting | Accounts grouped by kind, with the home's equity shown in its row |
| Behind a tap | Every 13C.3 edit field, links, review dates, earmark detail, valuation dates |
| Removed | Gradient hero · the separate "What you own" breakdown card (its colours now live inside the Own bar) · the standalone property card · row icons · repeated "Shared · Savings" metadata (sharing is the default; only individual owners get an initial) |
| Kept on purpose | "Includes $794,000 estimated", the **Est.** tag on each estimated row, and incomplete-value warnings (a group with a blank shows "1 not counted" next to its total; not in this sample) |

**Composition:**
- Text tabs (Accounts / Investments / History).
- Net worth in large type.
- **Two bars on the same scale:**
  - Own: split into Property, KiwiSaver, Cash & savings, Investments and Other.
  - Owe: one colour.
- The estimate line.
- Groups with a coloured dot that matches the Own bar, so the list is the legend.
- The home row carries a thin equity bar (equity vs loan) with "Equity $267,600 · Loan $512,400".

**Why it's easier:** one summary, one relationship visual, then the accounts. There's no second chart repeating the first. Boxes on the first screen drop from 18 to 5.

**Reachable:** everything from 13C.3:
- the add flow (+)
- the edit sheets
- property and mortgage links
- format 5
- Investments
- History
- review balances, moved to a quiet "Updated 1 Dec" link at the end

## What was removed (first screen, 390 × 844)
Measured by `tools/density.mjs`. It counts visible words, $ or % figures, filled or bordered boxes, and icons above the navigation. The header and nav aren't counted.

| Tab | Words | Figures ($, %) | Boxes (cards, tiles, chips, pills) | Icons |
|---|---|---|---|---|
| Home | 74 → **26** | 13 → **4** | 15 → **4** | 9 → **2** |
| Budget | 63 → **29** | 16 → **9** | 24 → **8** | 6 → **2** |
| Expenses | 79 → **37** | 18 → **12** | 17 → **5** | 5 → **1** |
| Goals | 64 → **38** | 16 → **14** | 34 → **15** | 8 → **5** |
| Wealth | 56 → **40** | 11 → **14** | 18 → **5** | 4 → **1** |

**Wealth shows *more* figures on the first screen.** The 14A hero and breakdown card pushed the accounts below the fold. Now the first screen reaches your actual accounts.

### Removed text (examples)
| Removed | Where the meaning went |
|---|---|
| "93% of Aroha's pay has a job. This is a plan: nothing has been moved yet." | The ring and "93% planned" |
| "Regular costs your plan pays for" | Removed (the tab name says it) |
| "per fortnight, from Bills & spending ($1,842)" | "of $1,842" under the bar |
| "On course for Aug 2027" (and similar captions on every goal) | The goal sheet |
| "94% planned" on Sam's payday row | Removed (Budget shows it) |
| "Aroha $168 · Sam $126 · 93% planned" | Allocation and Assign sheets |
| "A plan for each payday. Moni doesn't move money…" | The word "planned" next to the amount |
| "Moni plans where pay goes. It doesn't record purchases." (Quick Add) | Removed: the menu items say what they create |
| "'Saved' is what you've told Moni…" | The goal sheet |
| "Kia ora, Aroha", "Monday 7 December" | Removed (decorative) |
| "Where it goes · 8 allocations", "This fortnight · per fortnight", "Needs a look · 2" | Removed (the content is self-evident) |

### Removed components
- **Home:** gradient hero, 4 KPI tiles, 2 rings, 2 status pills, and 4 tinted icon squares.
- **Budget:** hero card, 2 person chips, the not-assigned panel, 8 allocation cards (with 8 icons, 8 owner chips and a nested bar), and the segmented control.
- **Expenses:** type legend, filter chips, 2 yearly-bill tiles with rings and pills, row icons, and the covered pill.
- **Goals:** segmented grid, status and deadline line, ownership chips, 4 tile bars or captions, and the footnote.
- **Wealth:** gradient hero, composition card and legend, standalone property card, and row icons.

## Accessibility (unchanged commitments)
- **Colour is never the only signal:**
  - every bar segment matches a labelled row
  - unplanned is hatched and outlined as well as uncoloured
  - shortfalls are written out ("$16 behind")
  - estimates carry "Est."
- **Bars:** each bar has a `role="img"` label listing every value.
- **Contrast:** all text passes 4.5:1. Chart marks and large figures pass 3:1 in both themes, including on the pastel goal tiles (`contrast-v2.md`). One shade (light Joint 4) failed at 2.95 and was darkened to 3.13.
- **Touch targets:** at least 44 px (Rebalance, Assign, Fix, the period control, rows).
- **Small screens:** the 320 px checks (`shots-v2/*-320-light.png`) hold up. The Budget group labels fit, and the Goals tiles wrap their names. At 430 px the layout simply gains space.

## Revised recommendation for Phase 14B
14B should build the **quiet foundations**, not the screens.

**Build:**
1. **Tokens:**
   - the 14A.1 palette (hue families, pastel pairs, one surface style), light and dark
   - type: display weight 650 with tight tracking for figures, 500–600 for text, tabular figures
2. **The icon-only FAB:**
   - per-tab screen-reader names
   - the Home menu
   - hide for viewers and on tabs with nothing to create
   - clearance padding
   - hide-while-scrolling
3. **One sheet component:**
   - a real `aria-labelledby` (ending "Settings" for every sheet)
   - focus in and back
   - "Discard?" on unsaved input
4. **The proportional bar component** (exact widths, internal separators, hatched remainder, selection dimming, `role="img"` label). Budget, Expenses, Wealth and the allocation sheet all reuse it.
5. **Row and group primitives** (the list-as-legend pattern).

**Acceptance criteria:**
- Every create action in the 14A migration table is still reachable, with one browser test per row.
- The FAB never contains text.
- Viewers see no FAB.
- Bar widths equal the calculated amounts exactly (unit test).
- No app screen changes appearance in 14B except the FAB replacing today's add buttons.

The screens follow in 14C (Budget), then 14D (Home and Goals), then 14E (Expenses and Wealth), each as its own draft PR.

**Not yet decided:** whether Concept B is approved as the Budget centrepiece. 14A.1 explores it further but doesn't assume approval.
