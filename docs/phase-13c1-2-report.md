# Phase 13C.1.2: Welcome, sign-in and create-account redesign

A visual and UX redesign of the signed-out screens, built in the same Indigo system as the five-step setup.

**Authentication itself is unchanged.**
- Same forms (`#fSignin`, `#fSignup`, `#fForgot`, `#fCodeIn`, `#fVerify`, `#fNewpass`).
- Same submit handlers and Supabase calls, same validation, same messages.
- Same Google sign-in, email verification, reset and session handling.

A check of the diff shows no line that calls Supabase auth was changed. There are no database, policy, Edge Function or secret changes, and the five-step setup is untouched.

## 1. What changed

**Welcome** (shown once per device, as before)
- The logo and wordmark, the three-slide carousel, the 3D ring, coins and stars, and the dots are gone. It is one screen:
  - **Headline:** "Know what every dollar is for, before payday."
  - **One sentence:** "Moni Money turns your pay into a simple plan: bills covered, savings set aside, and spending money you can actually spend. On your own or with a partner." This is the only place the name appears.
  - **A small example of a planned payday:** $2,400 split into Bills, Savings and Spending money, with a three-part bar. It shows what the app does rather than decorating the page. It is headed "Example payday plan", and screen readers hear it as one sentence.
  - **Get started** (primary) and **Sign in** (quiet text button).
- **Why one screen instead of slides:** the old slides repeated the same message three times with decorative art. Everything a new person needs (what it does, an example, how to start) fits on one phone screen, even at 320×568, so nobody has to swipe.

**Sign in**
- Logo block, wordmark, tagline, "Welcome to Moni Money" and the Sign in / Create account tabs are all removed. The heading is **Welcome back**, with no extra line.
- **What remains:**
  - email, password (with show/hide) and **Forgot password?** beside the password;
  - **Sign in** as the one main button;
  - Continue with Google, only when it's switched on;
  - **Email me a sign-in link instead**;
  - at the bottom, one quiet route: "New to Moni Money? **Create an account**".
- **Someone remembered on this device:** "Welcome back, Jarden", their email with an initial and **Not Jarden?**, then the password box (focused straight away).

**Create your account**
- One line that leads into setup: "Then we'll set up your budget together. It takes about three minutes."
- First name, email, and password (show/hide; "At least 8 characters" is read out with the box).
- **Create account**, Google if switched on, and "Already have an account? **Sign in**".
- Email verification is explained only on the next screen, when it applies. After the email link, the five-step setup opens directly.

**Other states** use the same layout and messages as before:
- Forgot password and "Check your email".
- Choose a new password (after a reset link).
- Email link sign-in and its "Check your email" (envelope mark, resend countdown, use a different email, back to sign in).
- "Something went wrong" (Try again, Sign out).
- "Time to update" (from 13C.2).
- An expired session returns to sign-in with "Your session has expired…".
- Sign-in errors, a cancelled or failed Google sign-in, and "Not you?" account switching.
- Setup step 1 (create or join a household) already used the setup design and is unchanged.
- Loading in and out uses the 13C.1.1 skeletons, which never show household data.

**Design**
- Indigo tokens (canvas, surface, ink, muted, line, accent) in light and dark.
- No card, shadow, logo, emoji, green or 3D art.
- Left-aligned headings like setup; 52px boxes with 17px text (no iPhone zoom); 54px buttons.
- Every control is at least 44px tall; the layout allows for the iPhone safe areas.
- Tablet and desktop: the same 440px column, centred.

**Motion**
- A short fade-and-rise when moving between screens, and the welcome's example bar fills in once.
- Buttons press down slightly; boxes have a soft focus ring.
- None of this runs with Reduce Motion, on the device or in the app. There are no delays.

**Behaviour**
- **Browser Back and Forward** move between welcome, sign in, create account, reset and email link. This only applies while signed out; it never reaches into the app.
- **Forms flow** with no pinned footer, so the keyboard can't cover a field or push a button over it. The heading doesn't move when the keyboard opens (tested by shrinking the screen).
- Error messages are announced (`role="alert"`). Information is announced politely (`role="status"`).

**Removed as no longer used:** `js/ui/hero-art.js` (the 3D welcome art) and the welcome-slide CSS.

## 2. Screenshots (`docs/phase-13c1-2/`)

- `compare-welcome.jpg`, `compare-signin.jpg`, `compare-signup.jpg`: before and after at 390, light and dark.
- `all-screens-light.jpg`, `all-screens-dark.jpg`: welcome, sign in, create account, remembered sign-in, reset, email link, check your email, something went wrong.
- `phones-320-430.jpg`: 320×568 and 430×932.
- `tablet-desktop.jpg`: 820×1180 and 1440×900.
- The tests also save `tests/browser/screenshots/p13c12-*.png`: every screen at 320, 390 and 1440 in both themes, the wrong-password message, the expired session and the remembered sign-in.

## 3. Tests

**New: `tests/browser/phase13c12.test.js` (14 tests)**
1. **Welcome → Get started → create account → check your email → the email link → setup step 1 → step 2.** It also checks the name appears once and there is no logo, carousel or 3D art.
2. **Welcome → Sign in:** a wrong password shows "That email and password don't match" as an alert, keeps the email, and the right password opens the budget.
3. **An invalid or empty email:** the form's own check stops it and nothing is sent.
4. **Password show/hide** keeps the value. Every box has a label and the right `autocomplete` for password managers and autofill.
5. **Google:** one button on sign in and create account when it's on, none when it's off; it leaves for Google with this app as the return address.
6. **Forgot password → "If there's an account…"** (never says whether an account exists) → back to sign in, then email link sign-in.
7. **Offline sign-in** says to check the connection and can be retried. An expired session returns to sign-in with the message.
8. **Browser Back and Forward**, and the on-screen Back.
9. **Remembered person:** "Welcome back, Jarden", password focused, username kept for password managers, "Not Jarden?" forgets the device.
10. **Keyboard (simulated)** by shortening the screen: the heading doesn't jump, and the field and Sign in stay reachable.
11. **Sizes and themes:** 320, 390, 430, 820 and 1440, light and dark, for welcome, sign in, create account, reset and email link. It checks:
    - nothing scrolls sideways or is cut off;
    - every control is at least 44px;
    - boxes use 16px+ text;
    - no logo;
    - the correct Indigo canvas;
    - on phones, both welcome actions are on screen without scrolling.
12. **Motion:** the entrance and the bar run with motion on, and not with Reduce Motion (device setting, and the app's own).
13. **Signing out:** no household names or amounts appear at any moment on the way to sign-in.
14. **Smallest phone (320×568) with any font:** the welcome fits without scrolling with Inter and with two fallback fonts (DejaVu Sans, Liberation Sans).

**Existing tests updated** to the new screens. Each still checks the same behaviour:
- `auth-7a` and `phase2`: the heading is now h1, and "Welcome to Moni Money" is now "Welcome back".
- `phase7b`: there is no wordmark on sign-in; the name is still checked in the tab title, the Home Screen title and the manifest.
- `phase7c`: the welcome is one screen, shown once per device, and Back is checked with the browser's own buttons as well.
- `phase7d1`: welcome layout at 320, 390 and 430.

The fake Supabase gained a wrong-password reply, an offline reply for sign-in and `resetPasswordForEmail` (test code only).

**Results**
- Unit (`npm test`): 367 passing in Pacific/Auckland and UTC.
- Browser (`npm run test:browser`, full suite, Chromium): **385 passing, 0 failing** locally before the font fix below; the three affected files (34 tests) were rerun after it and pass.
- **Found by GitHub's check:** GitHub's test machine has no Inter font, so it used a wider fallback font. On a 320×568 screen that pushed Sign in 13px below the bottom of the screen. Fixed with a tighter layout for short screens (under 600px tall) and by dropping the small caption under the example; test 14 now checks this with fallback fonts.
- There are no database changes, so the SQL suite isn't affected.

## 4. Limitations and still to check on a real iPhone

- **Chromium only.** WebKit isn't available here, and emulation does not replace a physical iPhone. Please check in Safari and from the Home Screen app:
  - the real keyboard on sign in and create account;
  - iCloud Keychain / password autofill and "Use strong password" on create account;
  - Google sign-in round trip;
  - the email link opening the app;
  - safe-area spacing on a notched phone.
- **Google** was tested with the fake service only (the button, the provider and the return address), not a real Google account.
- The welcome example uses fixed example figures ($2,400 and so on), headed "Example payday plan". It is not anyone's data.
- **Browser Back** covers the signed-out screens only. Once signed in, Back behaves as before.
- **Not started**, as asked: the Assets and Liabilities expansion. Nothing merged or deployed.
