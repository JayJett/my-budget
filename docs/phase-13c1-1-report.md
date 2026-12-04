# Phase 13C.1.1: Continue always shows the next step, and skeleton loading screens

A priority bug-fix release. Nothing here changes the database, the money maths, permissions or household separation. There are no migrations, nothing was deployed, and production Supabase was not touched.

## 1. What went wrong (root cause)

During setup, pressing **Continue** sometimes left a near-empty page on iPhone. Continue was squashed at the top, only part of a heading showed, and step 5 looked blank.

**The cause:** two unrelated things shared one class name.

- In 13C.1, the step animation marked the screen as "just arrived" by adding the class `su-in` to the setup screen's outer box (`.su-host`).
- `su-in` was **also** the class for the text boxes: `height:52px`, a 14px corner radius, padding and a border.
- So every time Continue was pressed with animations on, the **whole setup screen** was styled as a text box. It became 52 pixels tall and everything else was cut off.

Measured in the instrumented reproduction (390×844, motion on, Chromium):

| | Setup screen height | Corner radius | Continue button |
|---|---|---|---|
| Before the fix, just after Continue | **52 px** | 14 px | top: 11–65 px |
| After the fix | 844 px (the whole screen) | 0 | at the bottom of the screen |

**Why the tests missed it:** the browser tests run with Reduce Motion on, so the animation (and the class) never ran in them. iPhones usually have motion on.

Step 1 (creating a household) uses a different screen and was not affected. Every later step was.

Before the fix: `docs/phase-13c1-1/before-after.jpg` (left).

## 2. The fix (structural, not a patch)

**`js/ui/onboarding.js`**
- The "just arrived" marker is now an attribute, `data-enter`, not a class. No style rule can confuse it with a box's size.
- The text-box class was renamed `su-input` everywhere (`onboarding.js`, `auth.js`, `css/indigo.css`), so `su-in` no longer exists anywhere.

**`css/indigo.css`**: the setup screen's scroll container is now stated in full, so nothing else can resize it:
- It is pinned to the screen edges (`position:fixed; inset:0`).
- It never gets its own height, padding, border or corner radius.
- It scrolls inside itself, and the footer with the main button sticks to its bottom.
- The animation only fades and moves the content (`.su-body`), never the container. It is switched off by the device's Reduce Motion setting and by the app's own motion setting.

**A double tap on Continue** (and on Back, Resume and Confirm) now moves one step, never two.

**Honest saving at the end (financial safety)**
- **Before:** when setup was confirmed offline, the done screen said the plan was saved, and the unfinished setup was deleted straight away, even though the plan was only queued on the phone.
- **Now, offline:** the done screen says **"Your plan is on this phone. It hasn't reached your household yet: it'll send by itself when you're back online…"**
- The setup is kept on the phone until the server confirms it has the budget. Then it is dropped, and the screen changes to "You're ready for payday… Your plan is saved".
- If the app is closed before then, the next open drops the leftover setup only once the server copy has a budget. This is safe against duplicates: the queued save is one whole-budget write, applied once (the test checks one person, one bill and three accounts after reconnecting, not doubles).
- Linking you to your person in the plan also waits for the server copy.

## 3. Loading screens (skeletons)

**`js/ui/skeleton.js`** (new): each loading screen now shows grey blocks in the **shape** of the screen that's coming. The logo and "Loading…" are gone from in-app loading. The name and icon stay on the sign-in screens, the page title, the app metadata and the Home Screen icon.

| Kind | When |
|---|---|
| `app` | The first paint (a copy lives in `index.html`, so it shows before any script runs) and opening to Home |
| `page` | Opening to any other tab |
| `setup` | When this person has an unfinished setup for that household (refresh or reopen during setup) |
| `plain` | Signing out |

- **No data, ever.** The blocks hold no names and no amounts, so switching households can never flash the previous household's figures. A test watches every change during a switch to check this.
- **States are kept apart:**
  - loading: the skeleton;
  - taking too long: after 12 seconds the skeleton stops pulsing, says "This is taking longer than usual…" (or, offline, "You're offline, and this budget isn't saved on this device yet…") and offers **Try again**;
  - failed: the existing "Something went wrong" screen;
  - offline with a saved copy: the budget opens with the Offline status;
  - sign-in needed: the sign-in screens;
  - empty: setup.
- **No artificial wait.** The skeleton is replaced the moment the real screen is ready.
- **Accessibility:**
  - one `role="status"` line ("Loading your budget…" or "Loading your setup…");
  - the blocks are hidden from screen readers and can't be tapped;
  - Try again stays hidden until it's needed.
- **Motion and cost:**
  - a slow fade of opacity only (cheap to draw);
  - switched off by Reduce Motion, both the device setting and the app's own;
  - Indigo design tokens (`--ind-soft`, the canvas), light and dark; no green, no emoji.

**iPhone splash screens** (`tools/make-icons.mjs`, `icons/splash-*.png`)
- The old splash images still showed the wordmark "My Budget". They are now the Indigo canvas with the app icon and no text, at the same 10 sizes.
- The file names, sizes and `index.html` links are unchanged, and a unit test checks each one.
- A splash is a still picture: iOS can't animate it. The skeleton takes over as soon as the page loads.

## 4. Files changed

| File | Change |
|---|---|
| `js/ui/onboarding.js` | `data-enter` instead of the colliding class; `su-input`; double-tap guard; honest offline done screen; keeps the setup until the server confirms (`setupSaved`) |
| `js/ui/auth.js` | `showLoading()` chooses the skeleton by destination; every "Loading…" uses it; `su-input`; drops the setup once the server has the budget |
| `js/ui/skeleton.js` | New: skeleton shapes, the stall message and Try again |
| `css/indigo.css` | The setup container stated in full; `su-input`; skeleton styles |
| `index.html` | The first-paint skeleton (replaces the logo) |
| `tools/make-icons.mjs`, `icons/splash-*.png` | Splash screens without the wordmark |
| `sw.js` | New app version, so phones fetch the update |
| `tests/browser/phase13c11.test.js` | New: 10 browser tests, all with motion on |
| `tests/loading.test.js` | New: 5 unit tests (first-paint copy, no logo or figures, tokens, reduce motion, splash) |
| `tests/browser/phase13c1.test.js` | One assertion updated for the honest offline wording |

## 5. Tests

**New tests run with motion on**, the setting the earlier tests never covered. Run against the unchanged `main`, they **fail** with exactly the reported bug ("the setup screen fills the screen: … step 3 (just after Continue): height 52 … button top 11"). On this branch they pass.

They cover:
1. The full setup journey at **320, 375, 390, 402 and 430** wide (plus 390 dark), through to the finish. After every Continue, immediately and again after the animation, they check:
   - the screen fills the viewport;
   - the heading is whole;
   - the main button is at the bottom and nothing covers it;
   - the step has content.

   Step 5 must show the plan. The journey also includes a Continue with nothing filled in (the message shows and the screen stays whole), Back and Continue three times, and a single save at the end.
2. The animation really runs in the test, the container keeps only its own classes, and Reduce Motion gives the same screen.
3. A double tap moves one step.
4. Eleven bills on a 320×568 screen:
   - with the viewport shrunk to half height (a **simulation** of the keyboard);
   - the bill editor open over the "keyboard", then closed;
   - scrolled to the end, Back and forward;
   - every bill and the pay amount are kept.
5. A refresh at steps 3, 4 and 5 resumes with everything entered. The loading screen becomes the setup skeleton, and nothing is saved before Confirm.
6. Finishing offline:
   - the honest message;
   - the setup kept;
   - nothing sent;
   - then, back online: "saved", the setup dropped, one person, one bill and three accounts.
7. The first load shows the Home skeleton, with no logo, and then it's gone.
8. Skeletons in light and dark, every kind:
   - one status line;
   - no figures;
   - the Indigo canvas;
   - no sideways scroll;
   - no pulse under either Reduce Motion setting.
9. A stalled skeleton shows the message and Try again, with the offline wording when offline.
10. Switching households: no names, amounts or digits at any moment of the loading screen.

**Results on this branch:**
- Unit: `npm test`, 367 passing, in both Pacific/Auckland and UTC time.
- Database (disposable local Postgres): `npm run test:sql`, 113 passing.
- Browser: `npm run test:browser`, full suite (Chromium), **372 passing, 0 failing**.

The household isolation, permissions and money-maths suites are part of those runs and are unchanged.

## 6. Screenshots

In `docs/phase-13c1-1/`:
- `before-after.jpg`: step 3 at 390, before (52px screen) and after.
- `steps-390-light.jpg`, `steps-390-dark.jpg`: steps 1–5 and done.
- `steps-320-light.jpg`: steps 1–5 and done on the smallest screen.
- `skeletons.jpg`: Home, other tab and setup skeletons, light and dark, plus the "taking longer" state.
- `offline-and-long-list.jpg`: the honest offline done screen, and a long bill list at 320.
- `splash.jpg`: the new splash (1170×2532).

## 7. Still to test on a real iPhone

These were run in **Chromium only**. WebKit (Safari's engine) isn't installed in this test environment, and **no emulation replaces a physical iPhone**. Please check, in Safari and from the Home Screen app:
- Setup from step 1 to done with motion on (the normal iPhone setting): every Continue shows the full next step.
- Typing in each step with the real keyboard: the main button stays reachable, and the bill and account editors sit above the keyboard. (Tests only simulated the keyboard by shrinking the screen; the real visual viewport, `--su-kb`, wasn't tested.)
- Rotate, lock and unlock mid-setup, and switch apps and back: the step and values are kept.
- Airplane mode at step 5, then Confirm: "Your plan is on this phone". Turn it off: it changes to saved.
- Open the Home Screen app cold: the new splash (no "My Budget"), then the skeleton, then Home. iOS caches splash images, so the old one may show until the app is removed and re-added to the Home Screen.

## 8. Known limitations

- The splash is light only. iOS picks a splash by screen size, not by dark mode, so dark-mode phones see the light Indigo canvas for a moment before the dark skeleton.
- The very first paint always shows the Home-shaped skeleton (the page can't know the destination before scripts run). It switches to the setup shape within moments when a setup is being resumed.
- The other browser test files still default to Reduce Motion. The new file covers motion on for setup; widening every test to motion on is a separate job.
- Phase 13C.2 (the format guard) was already merged before this branch; this branch starts from that `main`. 13C.2's server-side migration is still unapplied, as before.
