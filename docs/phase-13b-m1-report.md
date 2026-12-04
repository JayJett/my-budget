# Phase 13B — M1 "Payday ready"

## What changed, in plain words

**The Payday Playbook now tells you what's left before payday.** Under the pay summary there's a short list, for example:

- "$240 of this pay isn't allocated yet" — **Allocate**
- "Spending is $300/fn short of your expenses" — **Fix** (opens the existing shortfall fixer)
- "Your expenses have no budget yet" — **Set a budget**
- "4 allocations don't have a destination" — **Choose**
- No pay entered yet — **Add pay**

When nothing is left, it says **Ready for payday** in one line. Over-allocated pay keeps the warning it already had, so nothing is shown twice. Expenses you haven't entered yet don't block "ready".

**Choose where your money goes, on one screen.** "Choose where your money goes" opens a setup screen inside the Playbook. It shows:
- "Pay goes into"
- one destination picker for each allocation that gets this pay
- "Different place for each person" on joint allocations, for couples

Each change saves through the same fields as before, so Undo and History record it. **Done** takes you back, and the Keep / Transfer / Set aside groups are already updated.

**No "Is this your pay?" when it can only be you.** In a household with one person and one member, the Playbook links you to that person automatically. It uses the same link "Yes, this is me" made before, and does it once, quietly. The tick-off checklist then just works. Couples are still asked once, and ticks stay private as before. If the link fails (for example offline), the old prompt shows instead.

**Home agrees with the Playbook.** The payday card shows "Ready for payday" or "N things to finish before payday". Tapping it opens the Playbook.

## What did not change

- **Numbers:** no calculation, amount, rounding or payday-date logic changed. The new `js/model/readiness.js` only reads the existing models (plan status, expense coverage and the payday plan), so every screen reports the same facts.
- **Not touched:** database, security rules, Supabase and the edge function.
- **Viewers:** they see the readiness list but get no Fix/Choose buttons and no setup screen.
- **Reduced Motion and offline** behave as before. The setup screen uses existing pickers at 44px tall with 16px text, so iPhone doesn't zoom.

## Tests

- **Unit tests:** 301 pass, including 7 new readiness tests covering:
  - no pay
  - ready
  - no expenses (still ready, with an optional next step)
  - unallocated pay, shortfall and destinations kept separate
  - over-allocated, for the household and for a person
  - no budget for expenses
  - one person in a couple
- **Browser tests:** 363 in the full run. 362 passed first time; the failure was a timing bug in one new test, now fixed. The 4 new tests in `tests/browser/phase13b.test.js` then passed 3 runs in a row. They cover:
  - **Solo, from nothing to ready:** Home and the Playbook agree, there's no identity prompt, the link is made for you, and all destinations are set on one screen. Only `dest`/`src` fields are saved, Undo appears, it ends at "Ready for payday" with the checklist on, and Home says "Ready for payday".
  - **Unallocated pay, shortfall and missing destinations:** these are three separate items, with exact amounts, and Fix opens the fixer.
  - **Couple:** the identity prompt is still asked, and setup offers "Different place for each person".
  - **View only:** the list is shown with no edit controls.
- **One existing test updated:** `phase10.test.js` "solo, nothing set up yet" used to tap "Yes, this is me". It now checks that the link happens without asking. Its other checks (amounts, no made-up transfers) are unchanged.
- **Function copy check:** up to date.
- **Not tested:** on a real iPhone.

## Screenshots

Before (current live app) and after were taken at 390px and 1280px, light and dark. Each sheet has a row for:
- new solo budget
- expenses over budget
- couple

The columns are: Home and Playbook before; then Home, Playbook, setup screen and Playbook after setup.
