# Phase 14A: Indigo Expressive design proposal

> **Superseded visually by [Phase 14A.1](REVISION-14A1.md).** The 14A visual direction below was not approved: it was too crowded, and the FAB had text labels. The audit, the FAB migration table, the terminology table and the data constraints in this document still apply. The visuals, the design-system styling and the 14B plan are replaced by 14A.1.

**What this is:** an audit and design exploration only. This PR changes **no app code, no database and nothing in production.** Everything is in `docs/phase-14a/`.

**Where the figures come from:** every figure in every screenshot belongs to one made-up household, "Aroha & Sam" (`tools/household.mjs`). The "current" screenshots come from the real app running locally against the fake Supabase used by the browser tests. The mockup figures were worked out by the app's own calculation engine (`js/model/calc.js`) for Monday 7 December 2026. Current and proposed therefore show the same money.

| Folder | Contents |
|---|---|
| `compare/` | **Current next to proposed, for each primary tab**, in light and dark (10 images) |
| `current/` | The real app today: 390 px light and dark, a full-length page, 320 px and 1280 px |
| `shots/` | The proposed mockups (390 px @2x, light and dark, plus 320 px and desktop) |
| `mockups/` | The HTML/CSS mockups. Open `mockups/index.html?s=budget&t=dark` in a browser |
| `tools/` | Scripts that regenerate everything (see the end of this document) |
| `contrast.md` | WCAG contrast results for the proposed colour tokens |

> **The Goals reference image.** The brief mentions an attached colourful Goals reference image, but no image reached me in the conversation. The Goals design below follows the written description (featured gradient card, varied tile sizes, circular and segmented indicators). If you send the image, I'll check the design against it.

---

## 1. Critical audit

**Method.**
- I read every view and sheet module (`js/ui/views/*`, `budget-sheets.js`, `rebalance.js`, `payday.js`, `expense-picker.js`, `wealth-add.js`, `charts.js`, `events.js`, `render.js`) and both stylesheets.
- I captured the real app with the synthetic household at 320, 390 and 1280 px, in light and dark.
- **V** means verified in code or a screenshot. **S** means a subjective design judgement.

### Home (`current/home-390-light.png`)
| | Finding |
|---|---|
| Preserve | The next-payday hero (amount, date, "in N days"), the readiness line, "Open Payday Playbook", the later-payday row. The Kia ora greeting. |
| Minor visual | Decorative rings compete with the amount (S). The greeting takes about 90 px of prime space (S). |
| Structural | Home holds only two status rows. It doesn't show the plan's shape, expenses coverage in figures, goals, or yearly bills coming due (V). Issues such as "Car rego is behind by $16" exist in `C.issues` but appear **nowhere** on Home (V: see problem 4). |
| Opportunity | A pay-cycle view, a plan meter that never implies money has moved, compact summary tiles, and a "Needs a look" list driven by `C.issues`. |

### Budget (`current/budget-390-light-full.png`)
| | Finding |
|---|---|
| Preserve | All allocation maths and the per-person % shares. The status card and its aria-live text. Fill N%. Rebalance (atomic, staleness check, review step). The person sheet. Payday plan. Fair split. The money flow and breakdown charts. Reorder. The solo/couple/shared/personal rules. |
| Minor visual | "Rebalance" is a bare text link floating above the hero (V). |
| Structural | The first screen is income and a period switch. **How pay splits isn't visible until you scroll past the status card, and then only as a plain list** (V). The visuals (money flow, donuts) sit in three collapsed sections at the very bottom (V). Personal allocations read "Spending / Aroha · Personal" and "Personal Goals / Aroha · Personal", which repeats itself (V). |
| Opportunity | Make the split itself the hero, with a single control for each action. |

### Expenses (`current/expenses-390-light-full.png`)
| | Finding |
|---|---|
| Preserve | The type groups, per-fortnight conversions, yearly (sinking) due months, set-aside progress and the On track/Behind chips. The expense picker (templates). Atomic add. Essentials. |
| Minor visual | "Sinking" is jargon (V). The section heading "Regular expenses" plus three type headers plus "+" icons add up to four header levels (V). |
| Structural | Four ways to create an expense (V: page head, one "+" per type, "Choose suggested", and the empty state). The period switch is repeated here, and it changes the **household-wide** setting (`viewAs` is saved in the budget), which is surprising on a sub-tab (V). |
| Opportunity | A visual "what this plan pays for" bar; yearly bills as cards with progress; one category-first Add. |

### Goals (`current/goals-390-light-full.png`)
| | Finding |
|---|---|
| Preserve | Saved vs target, the funding roll-over maths, goalStatus (ETA, on track, needs more), EF months-of-cover, milestone toasts, "Kept in", the "pick a pot" flow, Reorder, Combine pots. |
| Structural | Every goal is the same card with a thin bar. **The % and the status (ETA / on track) are only visible inside the sheet** (V). There's no hierarchy or featured goal. Ownership is shown only by section headings (V). |

### Wealth (`current/wealth-390-light-full.png`)
| | Finding |
|---|---|
| Preserve | **Everything from 13C.3:** categories, the property–mortgage link and equity, Est. values, the incomplete-values warnings, format 5, ownership labels, earmark reconciliation, review dates, Investments, History. |
| Minor visual | At 390 px, earmark text wraps awkwardly ("$18,150 for goals" breaks across lines) (V). |
| Structural | Net worth is a plain card. Assets vs debts are shown only as two numbers. The equity module is good but sits inside the Property list (V). The "Investments" sub-tab's empty state says "Add an investment account…" but **has no button** (V, `invest.js:25`). |
| Opportunity | A net-worth hero with own/owe bars, a composition bar, and a standalone property and equity card. |

### Cross-cutting
- **Add controls:** about 20 add controls in 5 different visual styles (V, list in section 4).
- **Hidden issues:** `C.issues` is calculated but never shown (V: `attnBox()` in `inputs.js:39` is never inserted, and the tab badges are `display:none` at `indigo.css:72`).
- **Dialog names:** every `#sheet` dialog announces itself as "Settings" (V, `index.html:59`).
- **Charts:** the money-flow Sankey and the donuts have no text or table alternative (V).
- **Tab semantics:** the main tab bar has `role=tablist` but no tabpanels and no roving tabindex (V).
- **Visual monotony:** the same white card is used for everything, with one accent colour and nothing linking colours between charts and rows (S).

---

## 2. Top 10 UI/UX problems
1. **The payday story is split up.** Home shows the next pay. Budget opens on income settings. Payday plan sits below eight allocations. Nothing shows "this pay → these jobs" in one picture. (V)
2. **Creating things is scattered.** About 20 add controls in 5 styles: text links in page heads, "+" icons per group, "Fill N%", empty-state buttons and an inline link. A newcomer has to learn a different spot on each tab. (V)
3. **Budget hides the split.** Allocations are a text list. The visual summaries are collapsed at the bottom, and two of them (the Sankey and the donuts) have no accessible alternative. (V)
4. **Problems the app already knows about are invisible.** `C.issues` (for example "Car rego is behind by $16", "Aroha's allocation adds up to 93%", "Emergency fund covers less than 3 months") isn't rendered. The tab badges are hidden, and the only trace is a hover or focus tooltip. (V)
5. **The same number has three names.** $294 appears as "left to allocate", "Pay still to allocate" and "pay without a job yet". $125.54 appears as "spare in bills plan" and "not yet assigned to an expense". (V)
6. **Goal cards hide progress.** There's no % or status on the cards, all cards look the same, and nothing highlights the goal you care about. (V)
7. **Screen-reader naming.** Every sheet is announced as "Settings". There are no tabpanels on the main tabs. Some phone targets are under 44 px (the `.linkish` "Mark them", the swatches at 40 px). (V)
8. **The period switch is duplicated and global.** Changing Week/Fortnight/Month on Expenses changes it for the whole household, including the partner's view. (V)
9. **Wealth is accurate but flat.** It's one long column of similar rows. Owning versus owing isn't visual. Equity sits inside a list. (V/S)
10. **Little visual hierarchy.** One card style and one accent colour, with colour not used to connect a chart to its rows, so every screen has a similar weight. (S)

---

## 3. Indigo Expressive design system (proposal)
The principle: **expressive in shape and colour, calm in words.** Every colour use has a label, every chart has a text alternative, and every tab shares the same skeleton: **title → hero visual → grouped cards → details on tap.**

### Typography
- **Font:** the system font stack (SF Pro on iPhone, Segoe/Roboto elsewhere).
  - Today's CSS names Inter, but Inter is never loaded (V), so the app already uses system fonts.
  - Keeping the system stack means no font download, offline-safe, and Dynamic Type support on iOS.
- **Scale:**

  | Style | Size and weight |
  |---|---|
  | Display (heroes) | 44/1.0, weight 800, tracking −0.035em, tabular figures |
  | Title | 30/1.05, weight 800 |
  | Section | 17, weight 750 |
  | Body | 15 |
  | Meta | 13 |
  | Micro | 12 (minimum) |
- **Numbers:** always `tabular-nums`. Cents are shown only where the source has cents (expenses), so the Budget shows whole dollars as today.
- **Dynamic text:** sizes are in rem, and cards reflow to a single column above 130% text. The FAB label hides at 320 px or with large text.

### Colour
- **Brand:** keep indigo `#414CC5`. The hero gradient is `#3B45C2 → #5847CC → #8656D3`; white text passes at 4.9–6.6:1.
- **Allocation roles** (categorical, each colour paired with an icon and name):

  | Role | Colour |
  |---|---|
  | Bills & spending | indigo |
  | Emergency fund | amber `#B97400` |
  | Joint goals | magenta |
  | Investments | violet |
  | Personal | **the person's own colour** (spending solid, goals striped) |
  | Not assigned | grey, hatched and outlined |
- **Personal accents:** the existing person colours (`--c-teal`, `--c-coral`…) identify *who* everywhere: chips, the Aroha/Sam brackets under the bar, and the personal allocation segments.
- **Pastels:** six pastel tile backgrounds (lilac, mint, peach, sky, butter, rose) for goals and quick-add tiles, each with a dark-mode variant.
- **Semantic:** good / warn / bad, always with an icon and a word ("On track", "Behind", "Covered"), and always with a soft background variant.
- **Contrast:** all text tokens pass 4.5:1 on cards and canvas in both themes, and all chart colours pass 3:1 against the card (`contrast.md`). Two colours failed the first pass and were corrected: amber was 2.53 and is now 3.78; "good" text was 4.42 on canvas and is now 5.49.
- **Light and dark:** every token has a dark value tuned separately (brighter mark colours, deeper surfaces), not inverted.

### Surfaces and shapes
- **Radius hierarchy:** hero 28 → card 22 → tile 18 → inner 14 → chip/pill 999.
- **Card variety:**
  - hero (gradient or white with large figures)
  - wide accent card (coloured left edge)
  - grid tile (coloured top edge)
  - pastel tile (goals)
  - list card
- **Elevation:** light mode uses a soft two-layer shadow. Dark mode uses no shadow and relies on lightness steps.

### Data visualisation rules
1. **The maths is visible:** every bar or ring segment equals its figure, and figures always sit next to the visual. Segments shorter than 5 px are padded to 5 px; their exact value is in the card and in the aria label.
2. **Never colour alone:** text labels, hatching for "not assigned" and "spare", stripes for personal goals, and the Joint / Aroha / Sam brackets.
3. **Every chart has a text alternative:** a `role="img"` label listing every value, plus the cards or legend as the visible equivalent.
4. **Plan, not transactions:** visuals say "planned", "set aside" or "saved (you told us)". Nothing says "moved", "paid" or "transferred".
5. **Negative and incomplete values:** debts are drawn as their own bar, never subtracted inside one bar. Estimates are marked "Est.", and blanks are listed as "not counted" (as in 13C.3).

### Motion
- **Small and purposeful:**
  - sheets slide up in 240 ms
  - the selected segment lifts
  - the FAB morphs from a labelled pill to a round button on scroll
  - goal rings draw once on first view
- **Reduced motion:** with `prefers-reduced-motion` or the app's own motion setting, everything appears in place with no transforms (same as today's `motion.js`).

### Layout
| Width | Behaviour |
|---|---|
| 320 | 12 px gutters, hero chips wrap under the amount, round FAB only |
| 375–390 | Reference layout, 16 px gutters, 2-column tiles |
| 430 | Same layout, more breathing room |
| Tablet ≥ 768 | 2-column content, sheets become centred dialogs |
| Desktop ≥ 1200 | Left rail navigation, create button in the rail, selection opens a right-hand detail panel instead of a sheet (`shots/budget-desktop-*.png`) |

- **Safe areas:** `env(safe-area-inset-*)` on the nav, FAB and sheets.
- **FAB clearance:** content gets bottom padding of nav + 96 px so the last card can scroll clear of the FAB.
- **Keyboard:** the FAB hides while the on-screen keyboard is open (detected with visualViewport), and sheets scroll the focused field into view.

---

## 4. Contextual FAB: interaction map and migration

### Behaviour
- **Position:** bottom-right, 16 px from the edge and 16 px above the nav, inside the safe area.
- **Size:** 56 px tall. At the top of a tab it shows a short label ("+ Expense"). After scrolling down 120 px it collapses to a round 56 px "+" and expands again on scroll up. At 320 px or with large text it is always round.
- **Name:** the accessible name is always the full action ("Add expense") whatever the visual state.
- **Keyboard order:** the FAB comes in the DOM right after the tab heading, so keyboard and screen-reader users reach it early even though it's drawn at the bottom.
- **Focus:** it opens a sheet with focus on the sheet heading, and the dialog gets a real `aria-labelledby` (which fixes "Settings"). On close, focus returns to the FAB. After a successful add, focus moves to the new row and a toast says "Added Electricity · Undo".
- **Unsaved input:** closing a sheet with typed input asks "Discard this expense?", as the expense picker and Rebalance already do.
- **Hidden when:**
  - you're a viewer
  - reorder mode is on
  - a sheet is open
  - the keyboard is open
  - the screen has nothing to create (Wealth → Investments and History)

  Offline it stays visible, because adds already queue and sync.
- **Never** used for Rebalance, Fill/Assign or any edit.

### Per tab
| Tab | FAB action | Opens |
|---|---|---|
| Home | **Add** | Quick Add sheet: Expense · Goal · Allocation · Asset or debt (each goes to the same flow as on its own tab). Only existing features. |
| Budget | **Allocation** | Today's new-allocation flow (blank allocation → account sheet), styled as a sheet with a Cancel that removes the blank row (existing behaviour). |
| Expenses | **Expense** | Category-first sheet: the 8 existing template groups (Housing, Utilities, Everyday, Insurance, Subscriptions, Car, Repayments, Family & pets) → template chips → name, amount, how often, kind (Fixed / Flexible / Yearly + due month), with a live "= $x per fortnight" preview. "Something else" is a blank form, and "Add several at once" opens today's picker. If a type filter is on, that type is preselected. |
| Goals | **Goal** | When more than one pot is funded, asks "Whose goal?" (Joint / Aroha / Sam), the same as today's pick pop-up; otherwise goes straight to the goal sheet. |
| Wealth → Accounts | **Asset or debt** | The 13C.3 picker unchanged (own/owe → category tiles → short form; nothing saved until you submit). |
| Wealth → Investments, History | hidden | Nothing to create. Investments' empty state gains a real "Add an investment account" button that opens the picker at Investments. History keeps "Save snapshot" in the page. |

### Migration: every current add control
| Current control (code) | New home | Reachable? |
|---|---|---|
| Budget "+ Add allocation" `[data-acc-new]` | **Budget FAB** | ✓ |
| Budget "+ Add a person" `[data-person-new]` in Pay details | Stays in **More → Pay details** (setup, capped at max people; not a frequent create) | ✓ |
| Budget "Fill N%" `[data-fill]` per person | **"Assign" on the "Not assigned" callout**, which opens the same Fill pop-up, with one row per person | ✓ |
| Budget "Rebalance" link `[data-rb-open]` | **"Rebalance" pill in the title row**, plus "Change amount" in the allocation sheet (opens Rebalance preselected) | ✓ |
| Budget welcome "Use the setup guide" / "Import" | Unchanged (empty budget only) | ✓ |
| Expenses page head "+ Add expense" `[data-sp-new]` | **Expenses FAB** | ✓ |
| Expenses "+" per type (×3) | Removed; **FAB with the type preselected from the filter chip** | ✓ |
| Expenses "Choose suggested expenses" `[data-xp-open]` | "Add several at once" inside the FAB sheet | ✓ |
| Expenses empty state "Choose from common expenses" | Unchanged (an empty-state call to action is the only content, so it isn't a duplicate) | ✓ |
| Goals page head "+ Add goal" `[data-goal-new]` | **Goals FAB** | ✓ |
| Goals "+" per group (×2–4) | Removed; the FAB asks "Whose goal?" | ✓ |
| Goals empty "Add a goal" | Empty-state "Create a goal" (the FAB shows as round only) | ✓ |
| Goals "Set up emergency fund" | The emergency-fund tile shows "Set a target" (this is an edit, not a create) | ✓ |
| Wealth "+ Add" `[data-nw-new]` | **Wealth FAB** | ✓ |
| Wealth "+" per group (×5) | Removed; the picker's category tiles are one tap | ✓ |
| Wealth empty "+ Add an account" | Unchanged | ✓ |
| Investments empty state (no button today) | **New** button opens the picker at Investments | ✓ (fixes a dead end) |
| History "Save snapshot" | Unchanged, in the page | ✓ |
| Home empty-state "Add your pay" / "Set a payday" / coverage fixes | Unchanged (they're fixes, not creates) | ✓ |
| Household menu "Create a household" | Unchanged | ✓ |

### Challenging the FAB
**For:**
- One consistent spot that's in thumb reach.
- It removes about 15 small "+" icons.
- It matches Material and iOS conventions that newcomers already know.

**Against:**
- A FAB covers content.
- An icon-only "+" is less discoverable than a labelled link.
- On Home, "+" is ambiguous: add *what*?

**Mitigations in this proposal:**
- the label at rest
- collapse on scroll
- bottom padding so nothing is permanently hidden
- the Home FAB opens a labelled choice

**Recommendation:**
- Keep the FAB on Budget, Expenses, Goals and Wealth.
- Treat the Home FAB as **optional**: prototype it in 14B and keep it only if it helps in a hallway test. Home is the newcomer's starting point, which is the argument for it.

---

## 5. Revised information hierarchy
| Tab | 1 · Hero | 2 · Supporting | 3 · On tap |
|---|---|---|---|
| **Home** | Next payday: who, amount, date, "in N days", **a plan meter for that pay** ("$2,232 planned · $168 spare", with "nothing has been moved yet"), and "Open payday plan" | The other person's payday. Four tiles: Planned, Not assigned, Expenses (covered?), Goals saved. **Needs a look** (from `C.issues`). Yearly bills coming up (from sinking items, the only dated data) | Each tile goes to its tab; Needs-a-look rows open the fix |
| **Budget** | Pay each fortnight + **the interactive stacked bar** with Joint / Aroha / Sam brackets + the "Not assigned" callout with Assign | Allocation cards in the same order and colours as the bar (Bills & spending card shows its expense coverage). Payday plan. "More about this plan" (pay details, fair split, money flow) | Allocation sheet: amount, % of pay, who puts in, what it covers, Edit / Change amount |
| **Expenses** | Planned expenses + bar (Fixed, Flexible, Yearly, Spare) against Bills & spending, with a Covered/Short chip | Filter chips (All / Fixed / Flexible / Yearly). Yearly bills as progress cards. Fixed bills and Flexible costs lists | Expense sheet (unchanged fields) |
| **Goals** | Featured goal (gradient, big %, saved of target, deadline, status, + per fortnight) | Total saved line. Varied tiles (wide for the emergency fund, tall for a big goal, square for others, a small "Reached" tile) with % rings, saved of target and status visible | Goal sheet: ring, still to save, each fortnight, deadline, where the money comes from, Kept in, Feature toggle, Edit |
| **Wealth** | Net worth + own/owe bars + estimate note | Composition bar. Property & equity card. Groups (Cash & savings, Investments, KiwiSaver, Other, You owe) with differentiated icons | The 13C.3 edit sheets unchanged |

**Removed or condensed explanatory text** (still available on tap, never deleted):
- the "How goals are funded" bullets
- the "How it works" (8 bullets)
- the Fair split paragraph
- the repeated "Manually entered balances"

These move into "About" rows inside the relevant sheet.

**Data honesty notes:**
- **Pay-cycle timeline:** regular expenses have no due date (only yearly sinking items have a due month), so Home shows paydays and yearly bills only. A full bill calendar would need a new field (a format change), which is **out of scope**.
- **Expense categories:** stored expenses have no category field. The Add flow uses the template groups, but the list stays grouped by kind (Fixed / Flexible / Yearly). Grouping by category later would need a stored field: a separate decision.

---

## 6. Budget concepts
All three use the same data, the same flow (see pay → see split → spot not-assigned/over → select → see amount and who and what → Change amount (Rebalance) or Edit → back) and no dragging.

| | **A · Allocation ring** (`shots/budget-a-*`) | **B · Stacked bar + expressive cards** (`shots/budget-*`, recommended) | **C · Money blocks** (`shots/budget-c-*`) |
|---|---|---|---|
| Idea | Donut with the selected allocation in the centre; legend list below | One 100% bar of pay, Joint/Aroha/Sam brackets, hatched "not assigned" at the end; cards below in bar order | Treemap: each block's area is its share of pay |
| Time to understand | Medium: angles are hard to compare; the centre helps | **Fast**: left-to-right reading; lengths are easy to compare; brackets tell the couple story | Fast for big blocks, poor for small ones |
| Tiny or zero amounts | Thin slivers; hard to tap | 5 px minimum segment, exact value in its card; zero allocations are listed under the bar as "Nothing planned" | Small blocks crush their text (see the $192 and $147 blocks in the mockup) |
| Over-allocation | Awkward (a ring can't exceed 100%) | **Natural**: the bar runs past a 100% marker in red stripes, with "Planned $X more than pay" | Awkward: the total area is fixed |
| Accessibility | A circular reading order is hard to describe | Linear order = reading order = card order; easy aria label | 2D layout has no obvious reading order |
| 320 px | Ring shrinks to ~200 px; OK | Good (verified: `shots/budget-320-light.png`) | Blocks become too small |
| Distinctiveness | Common | Distinctive when combined with the bracket row and expressive cards | Most distinctive |
| Complexity | Medium (SVG arcs, hit-testing) | **Low** (flex segments, same data as cards) | High (layout algorithm, resize handling) |
| Compatibility | Replaces donuts | Reuses rows, Rebalance and Fill as they are | Needs new interaction patterns |
| **Score /50** | 30 | **44** | 29 |

**Recommendation: B.** It shows the whole pay at a glance, handles not-assigned and over-allocation honestly, stays readable at 320 px, and maps one-to-one onto existing behaviour. The ring and the blocks remain good *secondary* visuals for "More about this plan" if wanted later.

The scores sum ten 1–5 ratings: time to understand, primary-action discoverability, ease of the payday plan, financial clarity, cognitive load, accessibility, distinctiveness, small screens, complexity (5 means simplest) and compatibility.

| | A | B | C |
|---|---|---|---|
| Understand | 3 | 5 | 3 |
| Discoverability | 3 | 4 | 3 |
| Payday plan | 3 | 5 | 3 |
| Financial clarity | 3 | 5 | 3 |
| Cognitive load | 3 | 4 | 3 |
| Accessibility | 2 | 5 | 2 |
| Distinctiveness | 2 | 4 | 5 |
| Small screen | 4 | 4 | 2 |
| Complexity | 3 | 4 | 2 |
| Compatibility | 4 | 4 | 3 |
| **Total** | 30 | 44 | 29 |

**The B selected state** (`shots/budget-selected-*`): tapping a segment or card dims the other segments and opens the allocation sheet. The sheet shows:
- the amount and % of pay
- **who puts in** (Aroha $960 = 40% of pay, Sam $882 = 42%)
- **what it covers** (Fixed / Flexible / Yearly / Spare)
- the note "A plan for each payday. Moni doesn't move money: you move it in your bank."
- **Edit details** and **Change amount** (opens Rebalance with this allocation chosen)

**Keeping the distinctions clear:**
- planned allocation (the bar)
- not assigned (hatched)
- over-allocated (red stripes past 100%)
- goal earmarks (the Goals tab: "saved, you told us")
- real account balances (Wealth only)

The Budget tab never shows account balances.

---

## 7. Goals redesign (`shots/goals-*`, `goals-detail-*`, `goals-empty-*`)
- **Featured card:**
  - a gradient from magenta through violet to indigo, with white text at 4.66–6.59:1
  - goal name and icon
  - **big %**, then "$3,400 of $8,000 saved"
  - deadline chip
  - status ("On track for Sep 2027") and "+$243 each fortnight"
  - a 20-square segmented indicator, decorative, since the % is already text
- **Choosing the featured goal:**
  - It's user-selected with "Feature this goal" in the goal sheet.
  - The default is the nearest deadline; if no goal has a deadline, the goal closest to done.
  - **Storage:** store the choice on the device (localStorage, per household) so **no data-format change** is needed. Sharing the choice between partners would need a stored field: a separate decision.
- **Tiles:**
  - wide (emergency fund, with a bar)
  - tall (the biggest-target goal, with a large ring)
  - square (others)
  - full-width "Reached" tile
  - pastel backgrounds, with ownership chips (Joint / Aroha / Sam)
  - **saved of target, % and status visible without opening anything**
- **Honesty:** a footnote says "'Saved' is what you've told Moni is already in savings. Each pay plans to add more." No amounts are invented: the figures are exactly `saved`, `target`, `goalStatus()` and the `allocGoals` per-period amount.
- **Detail sheet:**
  - ring and saved
  - still to save, each fortnight, deadline
  - "where the $243 comes from" (Aroha $129.60, Sam $113.40, from the existing split shares)
  - Kept in (account and earmark state)
  - Feature toggle and Edit goal
- **Empty state:** "What are you saving for?" with Create a goal and suggestion chips (prefill names only, no amounts).

---

## 8. Terminology: one word per idea
| Today (several variants) | Proposed |
|---|---|
| "left to allocate", "Pay still to allocate", "pay without a job yet" | **Not assigned** (verb: "Assign") |
| "Over-allocated by…" | **Planned $X more than pay** |
| "not yet assigned to an expense", "spare in bills plan" | **Spare** |
| Sinking | **Yearly bill** (save up for it) |
| Fixed / Flexible | **Fixed bill / Flexible cost** |
| Household income | **Pay each fortnight** (follows the period) |
| Payday Playbook / Payday plan (both used) | **Payday plan** |
| "Aroha — Personal Goals" | **Aroha's goals** |
| "Spending · Aroha · Personal" | **Aroha's spending** |
| Earmarked / "$18,150 for goals" / Reconciled | **For goals** · "All for goals" |
| ETA Oct 2036 | **On course for Oct 2036** |
| Owed | **You owe** |
| Review balances | **Update balances** |
| Rebalance | **Rebalance** (kept; sheet subtitle "Move money between allocations") |
| "Shared out" (goal help) | **Each pay adds** |

---

## 9. Phases 14A–14F (proposed; only 14A is authorised)
Each phase is a separate draft PR with screenshots, all suites green (unit, browser, SQL), and no schema or production changes.

| Phase | Scope | Acceptance criteria |
|---|---|---|
| **14A** (this PR) | Audit, design system, concepts, mockups, plan | Docs and mockups only; no app code; side-by-side current vs proposed for each tab |
| **14B** Foundations | Tokens in CSS (light/dark), the FAB component, the shared sheet (with a correct `aria-labelledby` for every sheet), sheet focus and discard handling, chip/tile/card primitives, scroll padding, the keyboard-hide rule | The FAB is on all tabs per the map; every old add control is either migrated or still reachable (a browser test per row of the migration table); viewers see no FAB; screen readers announce sheets by name; existing tests pass unchanged except selectors deliberately moved |
| **14C** Budget | Stacked bar + brackets + Not assigned callout + allocation cards + selection sheet + Rebalance pill + over-allocation display | Bar segments equal `C.rows` amounts exactly (unit test against calc); the aria label lists every value; over-allocation shown past 100%; Fill and Rebalance behave identically (same commits, same undo); 320/390/430/desktop screenshots |
| **14D** Home + Goals | Home hero plan meter, tiles, Needs a look (`C.issues`), yearly bills; Goals featured card, tiles, detail sheet, device-local featured choice, empty state | Every figure traces to existing calc fields; nothing says money moved; % and status visible on every goal tile; milestone toasts unchanged |
| **14E** Expenses + Wealth | Expenses hero bar, filter chips, yearly cards, category-first add sheet (templates); Wealth hero, own/owe bars, composition bar, property and equity card, Investments empty-state button | Expense add saves the same fields (amount, period, type, due, aside) as today; picker still atomic; Wealth figures equal `C.nw` exactly incl. estimates and incomplete; format-5 tests pass |
| **14F** Accessibility, testing, polish | axe-core runs on every tab and sheet, keyboard walkthrough, VoiceOver script, 200% text, reduced motion, colour-blind simulation, real-iPhone checklist | Zero axe violations at AA; documented manual checks (real-iPhone results reported only once actually done by you) |

---

## 10. What to prototype first
1. **Budget concept B with its selection sheet** (in 14B/14C). It's the core payday story and the highest-value, highest-risk change.
2. **The FAB with the category-first Add Expense sheet.** This tests the FAB idea, the shared sheet, focus and discard on the most-used create flow, and whether the Home FAB earns its place.
3. **The Goals featured card + tiles.** Mostly visual and low risk; a good showcase of the expressive direction.

---

## Regenerating
```bash
node --test docs/phase-14a/tools/current.test.mjs   # current-app screenshots (local, fake Supabase)
node docs/phase-14a/tools/render.mjs                # mockup screenshots
node docs/phase-14a/tools/compare.mjs               # side-by-side images
python3 docs/phase-14a/tools/shrink.py docs/phase-14a/current docs/phase-14a/shots docs/phase-14a/compare
node docs/phase-14a/tools/contrast.mjs              # contrast table
```
