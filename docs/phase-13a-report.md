# Phase 13A report: UI polish, visual consistency and interaction cleanup

Presentation only. Budget calculations, data, the database and household isolation are unchanged.

Before and after at 390 px. "Before" is the current live code (main) with an account that never chose a colour; "after" is this branch, with the same data:
- [Home greeting, headers, bottom navigation (light)](phase-13a/p13a-1-main-light.jpg)
- [Home greeting, headers, bottom navigation (dark)](phase-13a/p13a-2-main-dark.jpg)
- [Wealth (light)](phase-13a/p13a-3-wealth-light.jpg)
- [Wealth and the empty Expenses state (dark)](phase-13a/p13a-4-wealth-dark.jpg)
- [Household dropdown and the Settings drawer (light and dark)](phase-13a/p13a-5-menus.jpg)
- [Tour invitation and tour step (light and dark)](phase-13a/p13a-6-tours.jpg)
- [New-budget and empty states (light)](phase-13a/p13a-7-empty-light.jpg)
- [Hover on a Home status row (light and dark)](phase-13a/p13a-8-hover.jpg)

## A. Why the old green kept appearing
1. **The default accent was still Mint.** Accounts created before the Indigo redesign, and anyone who had never chosen a colour, still used dark green (#2F6B4F). Every button, selected state and highlight is drawn in the accent.
2. **The base palette underneath was never replaced.** `css/app.css` still defined the original green-slate colours (page, cards, dark hero card, soft tiles, "not allocated", dark theme). `css/indigo.css` only replaced them screen by screen.
3. **"Good news" was green**, including in Indigo's own palette, so every ✓ tile and positive line was green.
4. **The app icon, splash screens and installed-app theme colour** were green too.

## B. What changed
- **Colour**
  - **Base palette:** the base palette is now Indigo in light and dark, so anything not yet restyled screen by screen still looks right.
  - **Accent:** Indigo is the default. Every account is moved to Indigo once, recorded on the login as `lookV: 13`, so it happens once per person, not per device. A colour chosen afterwards, Mint included, is kept.
  - **Good news** uses the accent (Indigo). Warnings stay amber and problems red, so they still stand out.
  - **Charts:** joint allocations in charts use Indigo shades. People's colours and object colours people choose themselves (including Mint and Green) are left alone, since those are choices.
  - **Dimming:** dimmed backgrounds behind drawers, sheets and tours are a deep indigo tint, not green-black.
  - **Installed app:** the icon, splash screens and theme colour are Indigo.
- **Navigation:** no box behind the selected tab. It's shown by icon and label colour, a slightly heavier icon and label, and a small give when pressed.
- **Header and drawers**
  - **Branding:** no "Moni Money". The household's name is the title.
  - **Save status:** it only appears when there's something to say (saving, offline, paused, view only or a problem).
  - **Settings drawer:** slides in from the right, the side its button is on. The swipe to close goes right as well.
  - **Household menu:** the selected row is a soft Indigo tint.
- **Identity:** households default to a house icon and goals to a target, never a letter, so neither can be mistaken for a person's avatar. The household icon picker's first option is now "House (default)".
- **Pages**
  - **Titles:** the five big page titles are gone. They remain for screen readers.
  - **Greeting:** Home says "Kia ora, Jarden" using your first name ("Kia ora" when no name is set).
  - **Page actions** (Rebalance, + Add expense, + Add goal) sit on the right.
- **Home**
  - **Payday card:** the "Name · Take-home pay" line is gone. In a shared budget the name joins the label ("Next payday · Madi").
  - **Amounts** show cents only when there are some, like the rest of the app ($1,900, $177.31).
  - **Status rows** run edge to edge with a quiet hover and press, rounded to the card's corners, and keep good states ink with the icon carrying the meaning.
- **Disclosures:** one style everywhere (Forecast assumptions, Compare with today, Expense breakdown, Funding overview, Review balances and others): padding inside the card, 52px rows, a chevron that turns, and a short fade-in for the content.
- **Empty states:** centred, with a centred primary button (for example "Start with an account").
- **Expense amounts:** "$1,200/fn" on one line instead of stacked.
- **Tours and invitations:** Indigo surfaces, a 20px radius, a softer shadow, indigo dimming and a short pop-in.
- **Helper text:** removed "bills come out of here", "feeds the Invest tab" and "long-term" from account rows (the type says it), and "Nothing is filled in between." from History. Disclaimers, such as "Illustrative estimate after fees, not a guarantee", stay.
- **Motion**
  - **Shared values:** fast 120ms, standard 200ms, entering 280ms, one ease-out curve and one exit curve. The older timing names now point at these, so drawers, sheets, menus, toggles and tours match.
  - **Tab change:** a new tab fades in. This is opacity only, so nothing moves under your finger.
  - **Focus rings:** one style.
  - **Reduced motion:** everything goes still with Reduced motion, in either the app or the phone setting.

## C. Files
- **Styles:** `css/app.css` (base palette and dark hero tokens) and `css/indigo.css` (the shared "Phase 13A: polish" section).
- **Colour logic:**
  - `js/ui/accent-list.js` and `js/ui/accent.js`: default and one-time move to Indigo.
  - `js/ui/palette.js`: surfaces for custom accents.
  - `js/ui/charts.js`: joint shades.
- **Header, navigation and drawers:**
  - `js/ui/render.js`: header text, Wealth heading.
  - `js/ui/menu.js` and `js/ui/drawer.js`: right-hand drawer.
  - `js/ui/events.js`: tab fade.
  - `js/ui/household-look.js`: house default.
- **Views:**
  - `js/ui/views/home.js`: greeting, payday card, amounts.
  - `budget.js`, `spending.js` and `goals.js`: headings; `goals.js` also gets the target default.
  - `networth.js`: row text.
  - `progress.js`: History note.
- **Installed app:** `manifest.webmanifest`, `tools/make-icons.mjs`, the regenerated `icons/`, and `sw.js`.
- **Tests:**
  - New: `tests/browser/phase13a.test.js`, covering the one-time move to Indigo (and that a later choice sticks), the nav selected state, the header, drawer side, titles and greeting, default icons, disclosure style, and a scan for old green on every screen in light and dark.
  - Updated: `tests/accent.test.js` (contrast checks follow "good news = accent") and `tests/browser/progress-ui.test.js`.

## D. Testing
- **Lint, type-check, build:** not applicable (plain JavaScript, no build step).
- **Unit:** 294 pass. The contrast checks now follow "good news = accent".
- **Browser:**
  - The first full run after the changes found 22 older tests that asserted the previous design: the green default, the menu drawer on the left, letter icons, ".00" amounts on Home, the tint behind the selected tab, the "Home" title and "Take-home pay". Those tests were updated to the approved design.
  - **One move to Indigo per person:** the test sign-in now behaves like an account that has already been moved (`lookV: 13`). The move itself is tested from an older account in `phase13a.test.js`.
  - **No product bugs** were found by the run.
  - **Final full run:** 354 pass, 0 fail.
- **Checks in `phase13a.test.js`:**
  - **Old green:** scans every visible colour on all seven screens in light and dark. It fails when Mint is switched back on, which proves the check works.
  - **Navigation:** the selected tab has no background.
  - **Drawer:** the Settings drawer sits on the right edge.
  - **Titles and greeting:** pages have no visible titles but keep them for screen readers, and Home says "Kia ora, Jarden".
  - **Icons:** households and goals use symbols, not letters.
  - **Disclosures:** every one is a flex row with a chevron, at least 48px tall.
  - **Accent move:** an older account moves to Indigo once, and a later choice sticks.
- **Checked by eye:** the comparison sheets above (light and dark), plus a 320 px pass for long names and large amounts.
- **Animations:** checked in the code and with Reduced motion (the app and the phone setting). Screenshots can't show movement, so please look at the drawer, menus, tab changes and tours on the phone.
- **Not verified:** a real iPhone, including the home-screen icon after reinstalling the app.

## E. Follow-ups worth considering
- **Installed app icon:** iPhone keeps an installed app's old icon until it's removed and added to the Home Screen again.
- **Leftover CSS:** `css/app.css` still holds about 2,800 lines of older styles underneath Indigo. A later clean-up could delete what Indigo now fully covers, for less overriding and smaller files.
- **Wealth warning banner:** still uses its own pink. It's a warning so it stands out on purpose, but could share the amber warning style.

## F. Phase 13A.1 follow-up: Wealth warning and Edit assumptions
- **Over-earmark note** ("Joint Savings has $1,200 more promised to goals than is in it"): now the app's amber warning style, with the same round "!" as the Budget status card, instead of the pink problem panel.
- **Row badge** ("Over-earmarked by $1,200"): amber to match the note.
- **Edit assumptions** on Investments: a full-width button, like the other main actions.
- **Comparison:** [Wealth before and after](phase-13a/p13a1-wealth.jpg).
- **Tests:** a new check in `tests/browser/phase13a.test.js` (amber colours, full-width button). The Wealth, Investments and Phase 13A browser tests pass, and so do the unit tests, including the contrast checks for amber chips.
