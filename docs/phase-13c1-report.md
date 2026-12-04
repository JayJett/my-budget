# Phase 13C.1 — Setup and payday plan

A new household is now set up in five short steps. It ends with a payday plan you can use straight away:

1. Your budget
2. Your income
3. Your bills
4. Your accounts
5. Your payday plan

The look follows the approved mock-ups: Indigo light and dark, a step bar, no repeated logo and no old green.

## Screenshots of the real app

All screenshots come from the browser tests running the actual app against the fake Supabase, with made-up people and amounts.

- [One person, steps 1–4](phase-13c1/1-solo-steps-1-4.jpg)
- [One person: the plan, changing a part, done, Payday Playbook](phase-13c1/2-solo-plan-done.jpg)
- [A couple: step 1, partner adds pay later, whose account, the shared plan](phase-13c1/3-couple.jpg)
- [Required answers, a missing payday, places not chosen, bills more than pay, no bills, no accounts](phase-13c1/4-errors-and-none.jpg)
- [Welcome back after a refresh, saved offline, a viewer waiting](phase-13c1/5-resume-offline-viewer.jpg)
- Each step at each size:
  - 320 px: [light](phase-13c1/6-viewport-320-light.jpg), [dark](phase-13c1/6-viewport-320-dark.jpg)
  - 390 px: [light](phase-13c1/6-viewport-390-light.jpg), [dark](phase-13c1/6-viewport-390-dark.jpg)
  - 768 px: [light](phase-13c1/6-viewport-768-light.jpg), [dark](phase-13c1/6-viewport-768-dark.jpg)
  - 1440 px: [light](phase-13c1/6-viewport-1440-light.jpg), [dark](phase-13c1/6-viewport-1440-dark.jpg)

## What changed, in plain words

**Step 1, Your budget.** You choose "Just me", "Me and someone else" or "I've been invited", then type first names. The household name is suggested ("Sam's budget", "Sam & Alex") until you change it. Continue stays greyed out until you've made a choice. Anything missing is named, and the cursor goes to it.

**Step 2, Your income.** You enter take-home pay, how often it comes, and the last payday. The next payday appears under it ("Next payday: Thursday, 10 December"). A last payday in the future is refused. Each person needs their own date, and one person's date is never copied to the other. A partner who hasn't joined can be marked "will add their pay when they join". Nothing is filled in for them, and the plan says it uses the pay entered so far.

**Step 3, Your bills.**
- Tapping a suggestion opens its amount and how-often box. A bill only counts once it has an amount.
- Each bill can be changed or removed. A running total shows the bills per pay period, for example per fortnight.
- Each bill's amount is converted to your pay period. For example, $1,200 a month shows as "That's $553.85 a fortnight to put aside".
- Mortgage repayments are marked as repayments. The loan itself belongs in step 4.
- For couples the step is called **Your shared bills**. It says plainly that personal bills come out of each person's own spending money.
- You can tick "I don't have regular bills" instead.
- The sticky Continue button never covers the last bill. This is now tested at four phone sizes.

**Step 4, Your accounts.** There are three short sections:
- Everyday and savings
- KiwiSaver and investments
- Debts

Each section takes one or more accounts, or an honest "I don't have any". The screen explains the difference between real accounts and the plan. It asks for no logins or account numbers. A balance left blank shows as "Balance not added", never $0. Each account can be yours, your partner's, or Shared.

**Step 5, Your payday plan.**
- It shows your pay, your actual bills, what's planned and what's left.
- The bills part is sized to cover your bills. The rest uses the usual split.
- Every part says where it goes:
  - "Stays in Everyday", or a transfer to a named account.
  - If nothing has been chosen, it says "Choose where it goes". No made-up destination is shown.
- "On payday" lists the steps for each person: keep, then transfer.
- **Confirm my plan** stays off, with the reason shown, while:
  - the plan adds up to more than your pay;
  - some pay has no plan;
  - the bills part doesn't cover the bills;
  - a destination hasn't been chosen.
- If the bills are more than the pay, it says so and links back to Bills or Income.

**Done.** "You're ready for payday" appears only after the plan is really saved, together with what to do on the next payday. **Open my Payday Playbook** is the main button and **Go to Home** the second one.

**Who sees setup.**
- Only a brand-new household that has no budget sees setup.
- Anyone whose budget already exists never sees it, and setup never replaces a budget.
- A viewer of an empty household sees a quiet "still being set up" page.

## Safety

- **Saved once.** Confirm saves the whole plan as one change, using fixed ids. A retry after a failed save can't add anything twice. Before saving, setup checks that you're signed in, in the right household, and allowed to change it. If someone else set the budget up in the meantime, setup stops and opens theirs.
- **Undo.** Setup isn't something Undo can take back. The first real change after it can be undone, as before.
- **Offline.** Confirm while offline saves on this phone, says so, and syncs later.
- **Unfinished setup kept on this device.** It is kept for the same person and the same household only. It holds setup's own answers and nothing else: no passwords, codes, logins or account numbers. It is deleted:
  - after 7 days;
  - once the plan is saved;
  - when anyone signs out on the device;
  - for anyone else, when someone signs in.

  Over 64 KB it isn't kept at all. It doesn't follow you to another device, and the app never says it will.
- **"None" answers.** These are remembered in an extra field, `setup.none`, inside the budget. Older copies of the app ignore it, and there is no database change. Home then says "No regular bills to plan for" instead of asking for bills.

## Financial checks

The app's own calculations are used unchanged. Setup only fills in the inputs.

- **One person.** $2,400 a fortnight. Bills of $40,770 a year come to $1,568.08 a fortnight.
  - Bills part: 66% = $1,584, which covers the bills.
  - Rest: 10 / 7 / 10 / 7.
  - Payday steps: keep $1,824 in Everyday, transfer $408 to Online saver, transfer $168 to Investment fund.
  - The Playbook and Home both say "Ready for payday".
- **Couple.** Shared bills of $39,040 out of $111,600 a year of pay, so the bills part is 35%. Alex's monthly $4,100 splits into $820 + $1,435 + $1,066 + $533 + $246, adding to exactly $4,100.
- **Bills more than pay.** It shows "Over by $30.77 a fortnight", and the plan can't be confirmed.
- **Random check.** In 300 random households, the suggested plan always adds up to 100% and always covers the bills.

## Tests

- **Unit tests:** 341 pass. 40 are new: 33 for the setup model and 7 for the device draft.
- **Database tests (disposable local Postgres):** 102 pass.
- **Browser tests:** all 353 pass (fake Supabase, Chromium). The 14 new setup tests cover:
  - one person, start to finish;
  - a couple with different paydays;
  - a partner adding pay later;
  - required answers and Back;
  - refresh and "Welcome back";
  - no bills and no accounts;
  - bills more than pay;
  - changing the plan;
  - an existing budget and a viewer;
  - a failed save, Try again, and offline;
  - the draft kept to one person, and cleared on sign-out;
  - keyboard use;
  - 320 / 390 / 768 / 1440 px in light and dark;
  - step 1 inside the app.

### Older tests that walked through the old setup

Tests that only used setup to get into the app now go through the new setup, using the `completeSetup` helper in `tests/browser/helpers.js`. Tests of screens that no longer exist were removed or rewritten. Each removal is noted in its file with the new test that covers the same thing:

- **phase7b:** the old three-step journeys and the 5 width checks are now covered by phase13c1 tests 1–4, 6, 10 and 13. Kept: "joining goes straight to the budget", the colour choice, and Moni Money.
- **phase7c:**
  - The two "setup fits the screen" tests are now phase13c1 test 13.
  - "After setup: Show me around" is gone, because the end of setup now offers the Playbook.
  - The step 1 test now checks that the button stays on screen, instead of that the screen never grows.
- **phase7d1:**
  - The "Set up later" Undo test is gone.
  - The layout test is rewritten for the new steps. It also checks that the last bill and the last plan row sit above the footer.
- **phase8:** the "Make it look like yours" test is gone. The same choices are in Settings → Appearance, which is still tested.
- **phase9a:** five old step 4 tests became one: every kind of account is saved once, as typed; a duplicate name is caught; net worth is $22,650.
- **phase9a1, phase9c1:** the old step 4 button and expense-picker tests are gone; the new steps 3 and 4 cover them.
- **phase9c2, phase11b3, smoke, phase6-ui:** rewritten against the new steps.

## A bug found and fixed while doing this

For a household that already existed with no budget, setup starts at step 1 inside the app. There, typing a name and tapping Continue redrew the screen as the name box lost focus, so the first tap did nothing. The name box no longer redraws the screen. A new test does it with one real tap.

## Differences from the approved design, and what's still open

- **"Make it look like yours"** isn't part of setup any more; setup stays Indigo. Accent, theme and motion are in Settings → Appearance.
- **No tour offer** at the end of setup. Each tab still offers its own tour on a first visit.
- **Step 1 can scroll** on small phones, because the names are asked there. The Continue button stays on screen.
- **No separate joiner welcome screen.** "I've been invited" explains invitations on step 1, as before.
- **One destination per part in setup.** Different places per person are still available in the Payday Playbook.
- **Part names are unchanged**, for example "Bills & essentials" and "Joint Goals".
- **Reminders function copy.** The edge function's copy of `schema.js` is updated in the repo, because it now understands `setup`. It is **not deployed**; that needs your OK.
- **Drafts stay on one device.** As agreed, an unfinished setup doesn't move between devices.
- **Not tested in the browser:** the "someone else set this budget up meanwhile" path. It is covered by code review only.
- **Not tested on a real iPhone.** All checks ran in Chromium with phone sizes.
- **Not done, as agreed:** no merge, no deploy, no production Supabase change, and no Net Worth account-type expansion.
