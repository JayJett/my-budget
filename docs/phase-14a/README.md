# Phase 14A: Indigo Expressive design proposal

> **Superseded visually by [Phase 14A.1](REVISION-14A1.md), which is the approved source of truth.** The 14A visual direction (gradient heroes, KPI tiles, labelled FAB) was not approved and is not built. This file keeps what still applies: the audit, the FAB migration table, the terminology table and the data constraints. The FAB, data-visualisation, motion and layout sections below have been updated to match 14A.1 and what 14B builds; 14A's own page layouts are removed. Where anything here disagrees with `REVISION-14A1.md`, the revision wins.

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

### Typography, colour and surfaces
Replaced by 14A.1. The 14A type scale (weight 800 display), gradient heroes, role colours, pastel quick-add tiles and card radius hierarchy are **not** used. The approved tokens are in [`REVISION-14A1.md`](REVISION-14A1.md) (rules 5 and 6: one surface style; indigo = joint, teal = Aroha, coral = Sam; amber = attention; colour plays on Goals only) and, from 14B, in `css/indigo.css` as `--mx-*` variables, light and dark. The system font stack stays (no font download). Contrast results: `contrast-v2.md`.

### Data visualisation rules
1. **The maths is visible:** every bar or ring segment is exactly its share, with no minimum width and no padding. A tiny allocation stays tiny. It is still easy to select: a tap near a sliver selects it (a minimum touch target around it, without drawing it bigger), every segment is also a row in the list below, and the bar is keyboard reachable. Its exact value is in its row and in the aria label.
2. **Never colour alone:** text labels, hatching for "not assigned" and "spare", stripes for personal goals, and the Joint / Aroha / Sam brackets.
3. **Every chart has a text alternative:** a `role="img"` label listing every value, plus the cards or legend as the visible equivalent.
4. **Plan, not transactions:** visuals say "planned", "set aside" or "saved (you told us)". Nothing says "moved", "paid" or "transferred".
5. **Negative and incomplete values:** debts are drawn as their own bar, never subtracted inside one bar. Estimates are marked "Est.", and blanks are listed as "not counted" (as in 13C.3).

### Motion
- **Small and purposeful:**
  - sheets slide up in 240 ms
  - the selected segment lifts
  - the + turns into × while its Home menu is open
  - goal rings draw once on first view
- **Reduced motion:** with `prefers-reduced-motion` or the app's own motion setting, everything appears in place with no transforms (same as today's `motion.js`).

### Layout
| Width | Behaviour |
|---|---|
| 320 | 12 px gutters; the same round + as every other width |
| 375–390 | Reference layout, 16 px gutters, 2-column tiles |
| 430 | Same layout, more breathing room |
| Tablet ≥ 768 | 2-column content, sheets become centred dialogs |
| Desktop ≥ 1200 | Wider content column; the + sits just beside the content column, not in the far corner |

- **Safe areas:** `env(safe-area-inset-*)` on the nav, FAB and sheets.
- **+ clearance:** every page gets bottom padding of the tab bar's measured height + the + (58 px) + 18 px + 24 px, so the last row, amount or button always scrolls clear of the + and the tab bar. The tab bar's real height is measured, so it still works when larger text makes the bar taller.
- **No hiding tricks:** the + does not hide while scrolling and does not collapse or expand. Sheets are modal and cover it while they're open.

---

## 4. Contextual FAB: interaction map and migration

### Behaviour
- **Look:** one 58 px circle with a + icon only. No visible text, ever. No expand or collapse on scroll.
- **Position:** bottom-right, 16 px from the edge (plus the safe area) and 18 px above the tab bar, the same on every tab that has it.
- **Name:** a contextual accessible name: "Add to your budget" (Home), "Add allocation", "Add expense", "Add goal", "Add asset or debt".
- **Keyboard order:** after the page content, before the menus.
- **Focus:** each create flow keeps its existing focus (the name field for allocations, expenses and goals; the first choice in Add asset or debt). Every sheet is announced by its own title (`aria-labelledby`, which fixes "Settings"). On close, focus returns to the +.
- **Unsaved input:** the existing behaviour is kept: closing a brand-new blank item leaves nothing behind, Add asset or debt saves nothing until Add, and the flows that already ask before discarding still do.
- **Hidden when:**
  - you're a viewer
  - reorder mode is on
  - the setup guide is showing, or you're signed out
  - the screen has nothing to create (Wealth → Investments and History)

  Offline it stays visible, because adds already queue and sync.
- **Never** used for Rebalance, Fill/Assign or any edit.

### Per tab
| Tab | FAB action | Opens |
|---|---|---|
| Home | **Add to your budget** | A short Quick Add menu: Expense · Goal · Allocation · Asset or debt. Each item goes to its tab and starts the same flow as the + there. Only existing features. |
| Budget | **Allocation** | Today's new-allocation flow (blank allocation → account sheet), styled as a sheet with a Cancel that removes the blank row (existing behaviour). |
| Expenses | **Expense** | Today's expense sheet (starts as Flexible; Fixed or Yearly is chosen in the sheet). The billing frequency you enter is kept as entered. A category-first sheet is a later option (14E), not part of 14B. |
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
| Expenses "+" per type (×3) | Removed; **FAB**, with the type chosen in the sheet | ✓ |
| Expenses "Choose suggested expenses" `[data-xp-open]` | Kept in the page (it adds several at once, which the + doesn't) | ✓ |
| Expenses empty state "Choose from common expenses" | Unchanged (an empty-state call to action is the only content, so it isn't a duplicate) | ✓ |
| Goals page head "+ Add goal" `[data-goal-new]` | **Goals FAB** | ✓ |
| Goals "+" per group (×2–4) | Removed; the FAB asks "Whose goal?" | ✓ |
| Goals empty "Add a goal" | Kept (an empty-state call to action); the + is there too | ✓ |
| Goals "Set up emergency fund" | The emergency-fund tile shows "Set a target" (this is an edit, not a create) | ✓ |
| Wealth "+ Add" `[data-nw-new]` | **Wealth FAB** | ✓ |
| Wealth "+" per group (×5) | Removed; the picker asks asset or liability, then shows its category tiles | ✓ |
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

**Mitigations (14A.1):**
- a clear contextual name for screen readers on every tab
- bottom clearance so nothing is ever left under the + (tested at 320, 375, 390 and 430 px, and with larger text)
- on Home, the + opens a short menu whose items are labelled
- empty states keep their own labelled button

**Decision:** the + is on Home, Budget, Expenses, Goals and Wealth → Accounts. It has no text label and no scroll behaviour.

---

## 5–7. Page layouts (removed)
The 14A page layouts (the per-tab hierarchy, Budget concepts A/B/C with hero cards and allocation cards, and the Goals featured-card-plus-grid design) were not approved and have been removed from this document. The approved per-tab layouts, and what was removed from each tab and why, are in [`REVISION-14A1.md`](REVISION-14A1.md) under "Each tab". The 14A screenshots stay in `shots/` and `compare/` only as the record of what was rejected.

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

## 9. Phases 14A–14F (updated for 14A.1)
Each phase is a separate draft PR with screenshots, all suites green (unit, browser, SQL), and no schema or production changes.

| Phase | Scope | Acceptance criteria |
|---|---|---|
| **14A / 14A.1** (design PR) | Audit, design system, concepts, mockups, plan; then the 14A.1 redesign | Docs and mockups only; no app code; side-by-side current vs 14A vs 14A.1 for each tab |
| **14B** Foundations | `--mx-*` tokens (light/dark), type, spacing, the icon-only + (contextual names, Home Quick Add menu, hidden for viewers / reorder / nothing to create), clearance padding, every sheet named by its title, proportional bar / ring / row primitives, shared interactive states, reduced motion | The + replaces the old inline add buttons and every create flow is reachable (a browser test per path); viewers see no +; sheets announced by title; nothing ends up under the + or tab bar at 320/375/390/430 px and with larger text; no page layout changes |
| **14C** Budget | The 14A.1 Budget: Pay, one exactly proportional bar, group names, "$294 unplanned · Assign", list grouped Joint / Aroha / Sam, selected sheet with contributions from the split (not the owner), Rebalance | Bar segments equal `C.rows` amounts exactly (unit test against calc); small segments selectable by tap tolerance, list row and keyboard; Fill and Rebalance behave identically (same commits, same undo); 320/390/430/desktop screenshots |
| **14D** Home + Goals | Home: 216 px ring, "planned · unplanned" line, Plan payday, alerts from `C.issues`. Goals: featured card and pastel mosaic, legible at 320 px | Every figure traces to existing calc fields; nothing says money moved; name, %, saved and target readable at 320 px with no clipping; milestone toasts unchanged |
| **14E** Expenses + Wealth | Expenses: total, used-vs-spare bar, shortfall panel only when short, groups with rows as billed. Wealth: net worth, own/owe bars on one scale, groups as legend, equity in the home row | Original billing frequencies shown as entered; group totals and conversions equal `C.rows` to the cent; Wealth figures equal `C.nw` exactly incl. estimates, missing values and equity; all 13C.3 and format-5 tests pass |
| **14F** Accessibility, testing, polish | axe-core runs on every tab and sheet, keyboard walkthrough, VoiceOver script, 200% text, reduced motion, colour-blind simulation, real-iPhone checklist | Zero axe violations at AA; documented manual checks (real-iPhone results reported only once actually done by you) |

---

## 10. Order
14B (foundations) first, then 14C (Budget), 14D (Home and Goals), 14E (Expenses and Wealth) and 14F (accessibility and polish), each as its own draft PR.

---

## Regenerating
```bash
node --test docs/phase-14a/tools/current.test.mjs   # current-app screenshots (local, fake Supabase)
node docs/phase-14a/tools/render.mjs                # mockup screenshots
node docs/phase-14a/tools/compare.mjs               # side-by-side images
python3 docs/phase-14a/tools/shrink.py docs/phase-14a/current docs/phase-14a/shots docs/phase-14a/compare
node docs/phase-14a/tools/contrast.mjs              # contrast table
```
