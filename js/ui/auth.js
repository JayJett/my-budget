import { clearBank } from "./workspace.js";
/* Signing in, choosing and switching households, roles, and starting the setup guide. */
import { app } from "./ctx.js";
import { $, esc, toast, closePop, openPop } from "./dom.js";
import { render } from "./render.js";
import { createStore, sessionIdentity, isNetworkError, clearDeviceCopies, hasLegacyBudgetDraft, hasDeviceBudgetDrafts } from "../sync/store.js";
import { blankBudget, isNewerFormatError } from "../model/schema.js";
import { updateApp, updateTriedRecently } from "./app-update.js";
import { showSkeleton, armStall } from "./skeleton.js";
import { startSetup, startWaiting, endSetup, hasLegacyAccountDraft, suFrame, suFoot, suOpt, suField, ICONS, setupSaved } from "./onboarding.js";
import { keepNames, purgeDrafts, clearDraft, loadDraft } from "../sync/setup-draft.js";
import { loadSnapshots, ensureMonthly } from "./views/progress.js";
import { rememberChange, resetUndo, updateUndo, historyNoticeRemote } from "./history.js";
import { loadReminders, resetReminders, openFromHash } from "./reminders.js";
import { disablePush } from "./push.js";
import { closeDrawer } from "./drawer.js";
import { useAccentOf, resetAccent, beginAccentRegistration } from "./accent.js";
import { NEW_USER_ACCENT } from "./accent-list.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../config.js";
import { calm } from "./motion.js";

const here = () => location.origin + location.pathname;
/* Emails with a code to type in (Phase 7A) need Supabase's email templates to include the code, and
   customising those needs your own email service (custom SMTP). Until then the emails are Supabase's
   standard ones, which contain a link only, so the app asks people to open the link. Set this to true
   once the templates include {{ .Token }} again (see docs/auth-setup.md): the code screens come back. */
export const EMAIL_CODES = false;
const what = () => EMAIL_CODES ? "code" : "link";

/* Phase 13C.1.2: one quiet layout for every signed-out screen (the same Indigo look as setup).
   No logo or wordmark on these screens: the name appears once, in the welcome's sentence, and in the
   page title and app metadata. The welcome (shown once per device, as before) is a single screen with
   a small example of the product itself: a payday split into bills, savings and spending. */
const WELCOME_KEY = "mb-welcome-seen";
const welcomeSeen = () => { try { return localStorage.getItem(WELCOME_KEY) === "1"; } catch (_) { return true; } };
const markWelcome = () => { try { localStorage.setItem(WELCOME_KEY, "1"); } catch (_) {} };
const CHEV = `<svg viewBox="0 0 16 16" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>`;
const EYE = `<svg class="eye-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg><svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16"/><path d="M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6.2 7.4A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 4.2-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;
const MAIL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.8 6.2 12 12.5l8.2-6.3"/></svg>`;
const auBack = to => `<button class="au-back" type="button" data-auth="${to}" aria-label="Back">${CHEV}</button>`;
const auField = (id, label, input, help = "") => `<div class="au-field"><label class="au-label" for="${id}">${label}</label>${input}${help ? `<small class="au-help" id="${id}Help">${help}</small>` : ""}</div>`;
const auEmail = (id, val = "") => `<input class="au-input" id="${id}" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" value="${esc(val)}" required>`;
const auPass = (id, ac, help = false) => `<div class="au-pw"><input class="au-input" id="${id}" type="password" name="password" autocomplete="${ac}"${ac === "new-password" ? ' minlength="8"' : ""}${help ? ` aria-describedby="${id}Help"` : ""} required><button class="au-eye" type="button" data-pw aria-label="Show password" aria-pressed="false">${EYE}</button></div>`;
/** The welcome's example: what a planned payday looks like (example figures, not anyone's data). */
const DEMO = [["Bills", "Rent, power, phone", "$1,120", 47], ["Savings", "Emergency fund and goals", "$480", 20], ["Spending money", "Yours to spend", "$800", 33]];
const welcomeHTML = () => `<div class="au-wl">
  <h1 id="obTitle" tabindex="-1">Know what every dollar is for, before payday.</h1>
  <p class="au-lead">Moni Money turns your pay into a simple plan: bills covered, savings set aside, and spending money you can actually spend. On your own or with a partner.</p>
  <figure class="au-demo" aria-label="An example payday plan: $2,400 of pay split into bills $1,120, savings $480 and spending money $800.">
    <div class="au-demo-h" aria-hidden="true"><span>Example payday plan</span><b>$2,400</b></div>
    <div class="au-demo-bar" aria-hidden="true">${DEMO.map(([, , , f], i) => `<i class="c${i}" style="--f:${f}"></i>`).join("")}</div>
    <ul class="au-demo-rows" aria-hidden="true">${DEMO.map(([h, t, v], i) => `<li><i class="c${i}"></i><span><b>${h}</b><small>${t}</small></span><em>${v}</em></li>`).join("")}</ul>
  </figure>
</div>`;
let lastAuMode = null;

/* ---------- "Welcome back, Jarden": remembered on this device only ---------- */
const WELCOME = "mb-welcome";
const remembered = () => { try { return JSON.parse(localStorage.getItem(WELCOME) || "null"); } catch (_) { return null; } };
function rememberMe() {
  const u = app.session && app.session.user; if (!u) return;
  try { localStorage.setItem(WELCOME, JSON.stringify({ name: (u.user_metadata && u.user_metadata.name) || "", email: u.email || "" })); } catch (_) {}
}
/** Forget this person on this device: the welcome-back name, the offline copy of who they are,
    and every budget copy (used for "Not you?", signing out and deleting the account). */
function forgetMe(options) {
  if (options?.discardDraftsFor && options.discardDraftsFor === app.meId) stopStore();
  try { localStorage.removeItem(WELCOME); localStorage.removeItem(OFFLINE); } catch (_) {}
  clearDeviceCopies(options);
}

/* ---------- what's needed to open the app offline: who you are and your households ---------- */
const OFFLINE = "mb-offline";
const OFFLINE_MSG = "You’re offline. You can keep working: changes are kept on this phone and sync when you’re back online.";
const offlineProfile = () => { try { return JSON.parse(localStorage.getItem(OFFLINE) || "null"); } catch (_) { return null; } };
function saveOfflineProfile() {
  const u = app.session && app.session.user; if (!u || app.session.offline) return;
  const prev = offlineProfile(), members = { ...((prev && prev.user.id === u.id && prev.members) || {}) };
  if (app.household) members[app.household.id] = app.members;
  try { localStorage.setItem(OFFLINE, JSON.stringify({ user: { id: u.id, email: u.email, user_metadata: u.user_metadata || {} }, households: app.households, members })); } catch (_) {}
}
app.saveOfflineProfile = saveOfflineProfile;
const lastHHKey = () => `mb-household-${app.meId}`;

/* ---------- small helpers (Phase 7A) ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** Give up waiting after `ms` (the request may still finish: callers check before doing anything twice). */
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("Timed out"), { timeout: true })), ms))]);
/** The sign-in itself is no longer valid (expired, revoked, or the database didn't see one). */
const isAuthError = e => !!e && (e.status === 401 || /jwt|not signed in|refresh token|session (has )?expired|invalid claim/i.test((e.message || "") + " " + (e.code || "")));

/* ---------- "check your email" in progress: remembered on this device, so a refresh doesn't lose it ----------
   Only the email address and which kind of code it is (never a code or a token). Cleared once you're signed in. */
const PENDING = "mb-verify";
const DAY_MS = 864e5;
function pending() { try { const p = JSON.parse(localStorage.getItem(PENDING) || "null"); return p && p.email && Date.now() - p.at < DAY_MS ? p : null; } catch (_) { return null; } }
function setPending(p) { try { localStorage.setItem(PENDING, JSON.stringify({ ...pending(), ...p, at: (pending() && pending().at) || Date.now() })); } catch (_) {} }
function startPending(email, kind) { try { localStorage.setItem(PENDING, JSON.stringify({ email, kind, at: Date.now() })); } catch (_) {} }
function clearPending() { try { localStorage.removeItem(PENDING); } catch (_) {} }

/* ---------- Google / Apple: only shown when this Supabase project has them switched on ----------
   The project's public auth settings say which providers are enabled, so a button never appears
   for a provider that would just fail. Nothing secret is involved. */
const PROVIDERS = { google: "Google", apple: "Apple" };
let providers = []; // e.g. ["apple", "google"], once known
async function loadProviders() {
  try {
    const r = await withTimeout(fetch(`${SUPABASE_URL.trim().replace(/\/$/, "")}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY.trim() } }), 8000);
    if (!r.ok) return;
    const ext = (await r.json()).external || {};
    providers = Object.keys(PROVIDERS).filter(k => ext[k] === true).sort();
    const shown = $("#auth"); if (!shown.hidden && shown.querySelector("[data-oauth-slot]")) shown.querySelector("[data-oauth-slot]").outerHTML = oauthButtons();
  } catch (_) { /* unknown: show no provider buttons */ }
}
const ICON = {
  apple: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M11.2 8.5c0-1.6 1.3-2.3 1.4-2.4-.8-1.1-1.9-1.3-2.3-1.3-1-.1-1.9.6-2.4.6-.5 0-1.3-.6-2.1-.5-1.1 0-2.1.6-2.6 1.6-1.1 2-.3 4.9.8 6.5.5.8 1.2 1.6 2 1.6s1.1-.5 2.1-.5 1.2.5 2.1.5c.9 0 1.4-.8 1.9-1.6.6-.9.8-1.7.8-1.8 0 0-1.6-.6-1.7-2.7zM9.6 3.6c.4-.5.7-1.2.6-1.9-.6 0-1.4.4-1.8.9-.4.4-.7 1.1-.6 1.8.7.1 1.4-.3 1.8-.8z"/></svg>',
  google: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#4285F4" d="M15.4 8.2c0-.5 0-1-.1-1.5H8v2.8h4.2c-.2 1-.7 1.8-1.5 2.3v1.9h2.4c1.4-1.3 2.3-3.2 2.3-5.5z"/><path fill="#34A853" d="M8 15.6c2 0 3.7-.7 5-1.8l-2.4-1.9c-.7.5-1.5.7-2.6.7-2 0-3.6-1.3-4.2-3.1H1.3v1.9C2.5 13.9 5 15.6 8 15.6z"/><path fill="#FBBC05" d="M3.8 9.5c-.3-.9-.3-1.9 0-2.8V4.8H1.3a7.6 7.6 0 0 0 0 6.6z"/><path fill="#EA4335" d="M8 3.4c1.1 0 2.1.4 2.9 1.1l2.1-2.1A7.3 7.3 0 0 0 1.3 4.8l2.5 1.9C4.4 4.8 6 3.4 8 3.4z"/></svg>',
};
const oauthButtons = () => `<div class="au-alt" data-oauth-slot>${providers.length ? `<div class="au-or"><span>or</span></div>${providers.map(p => `<button class="au-btn alt" type="button" data-oauth="${p}">${ICON[p]}<span>Continue with ${PROVIDERS[p]}</span></button>`).join("")}` : ""}</div>`;

/* ---------- coming back from an email link or Google/Apple with an error ---------- */
function callbackError() {
  const raw = (location.hash || "").replace(/^#/, "") + "&" + (location.search || "").replace(/^\?/, "");
  const q = new URLSearchParams(raw), code = q.get("error_code") || q.get("error");
  if (!code) return null;
  // Remove it from the address bar (and any other sign-in leftovers), keeping only the app's own address
  try { history.replaceState(null, "", location.pathname); } catch (_) {}
  if (/otp_expired|expired/i.test(code + (q.get("error_description") || ""))) return "That link has expired or was already used. If you opened it before, your email is confirmed: sign in. Otherwise request a new code.";
  if (/access_denied/i.test(code)) return "Sign-in was cancelled. Choose how you’d like to sign in.";
  return "That sign-in didn’t work. Please try again.";
}

/* ---------- save status in the header ---------- */
function setStatus(text, cls, tip) {
  const el = $("#saveState"); el.className = "save-state " + (cls || ""); $("#saveText").textContent = text;
  if (tip !== undefined) el.dataset.tip = tip;
}
function nameOf(id) {
  if (!id) return "";
  if (id === app.meId) return "you";
  const m = app.members.find(x => x.user_id === id); return (m && (m.display_name || (m.email || "").split("@")[0])) || "someone";
}
function showSaved(meta) {
  if (meta !== undefined) lastSavedMeta = meta;
  if (livePaused) { setStatus("Live updates paused", "paused"); delete $("#saveState").dataset.tip; return; }
  if (app.role === "viewer") { setStatus("View only", "ro", "You can see this budget but not change it. An owner can change your role."); return; }
  if (!meta || !meta.at) { setStatus("Saved", "", "Changes save automatically."); return; }
  const when = new Date(meta.at).toLocaleString("en-NZ", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), who = nameOf(meta.by);
  setStatus("Saved", "", `Changes save automatically. Last change${who ? ` by ${who}` : ""}, ${when}.`);
}
const showConn = msg => { const c = $("#conn"); c.textContent = msg || ""; c.hidden = !msg; };

/** Redraw after someone else's change, keeping the cursor where it was. */
function applyRemoteView(meta) {
  if (app.setup) return; // don't interrupt the setup guide
  const ae = document.activeElement;
  const focus = ae && ae.dataset && ae.dataset.f ? { l: ae.dataset.l, i: ae.dataset.i, f: ae.dataset.f, s: ae.selectionStart } : null, y = window.scrollY;
  app.hasData = true;
  render(); window.scrollTo(0, y);
  if (focus) {
    const el = document.querySelector(`[data-l="${CSS.escape(focus.l)}"][data-i="${CSS.escape(focus.i)}"][data-f="${CSS.escape(focus.f)}"]`);
    if (el) { el.focus(); try { if (focus.s !== null && focus.s !== undefined) el.setSelectionRange(focus.s, focus.s); } catch (_) {} }
  }
  if (meta && !meta.self && meta.by && meta.by !== app.meId) { toast(`Updated by ${nameOf(meta.by)}`); historyNoticeRemote(); }
}

/* ---------- sign-in screens ---------- */
let recovering = false, entering = null;
let householdOpen = 0, authEpoch = 0, appliedAuthEpoch = 0, observedUser = null, observedSession = null;

/** (Phase 13C.1.1) The loading screen: the shape of where you're going, never data and never the logo.
    Setup when this person has an unfinished setup for that household, otherwise Home or another tab. */
export function showLoading(householdId = null, kind = null) {
  const el = $("#auth"), wasShowing = !el.hidden;
  document.body.classList.add("signed-out"); el.hidden = false; el.classList.add("im");
  if (!kind) {
    let hh = householdId; if (!hh && app.meId) try { hh = localStorage.getItem(lastHHKey()); } catch (_) {}
    kind = app.meId && hh && loadDraft(app.meId, hh) ? "setup" : app.tab && app.tab !== "home" ? "page" : "app";
  }
  const cur = wasShowing && el.querySelector(`.sk[data-sk="${kind}"]:not(.stalled)`);
  if (cur) { if (!cur._stall) armStall(el); return; } // already on screen (e.g. the copy in index.html): no flicker
  showSkeleton(el, kind);
}
export function showAuth(mode, msg, kind) {
  if (mode === "loading") return showLoading();
  document.body.classList.add("signed-out"); const el = $("#auth"); el.hidden = false; el.classList.add("im");
  if (mode === "signin" && !msg && !remembered() && !welcomeSeen()) mode = "welcome";
  const m = `<div class="msg ${kind || "err"}" id="authMsg" role="${kind === "info" || kind === "ok" ? "status" : "alert"}">${msg ? esc(msg) : ""}</div>`;
  const me = remembered();
  let body = "";
  if (mode === "household") {
    // Setup step 1 (Phase 13C.1): who it's for, first names and the household's name. Creating it is the
    // same reliable createHousehold() as Phase 7A (it can't make two). The names wait in this tab only
    // (sync/setup-draft.js) until the household exists and step 2 opens. Nothing is chosen for you.
    const email = app.session ? app.session.user.email : "";
    const md = (app.session && app.session.user.user_metadata) || {};
    const nm = md.name || (md.full_name || "").trim().split(/\s+/)[0] || ""; // Google/Apple may give a full name, or none at all
    const inp = (name, id, val, ac) => `<input class="su-input" id="${id}" type="text" name="${name}" value="${esc(val)}" maxlength="${name === "name" ? 60 : 40}" autocomplete="${ac}">`;
    body = `<h1 id="obTitle" tabindex="-1">Who is this budget for?</h1><p class="lead">${nm ? `Hi ${esc(nm)}! ` : ""}You can invite people later.</p>${m}
      <fieldset class="su-opts"><legend class="sr-only">Who is this budget for?</legend>
        ${suOpt("obmode", "solo", "Just me", "My own money and bills", ICONS.solo, false)}
        ${suOpt("obmode", "with", "Me and someone else", "A partner, flatmate or family, with shared bills", ICONS.with, false)}
        ${suOpt("obmode", "join", "I’ve been invited", "Join a household that’s already set up", ICONS.join, false)}</fieldset>
      <div class="ob-name" hidden><p class="su-label">Who’s in it?</p>
        ${suField("Your first name", inp("me", "hhMe", nm, "given-name"), "", "hhMe")}
        <div class="ob-them" hidden>${suField("Their first name", inp("them", "hhThem", "", "off"), "", "hhThem")}</div>
        ${suField("Household name <small>(you can change it later)</small>", inp("name", "hhName", nm ? nm + "’s budget" : "My budget", "off"), "", "hhName")}</div>
      <div class="ob-join" hidden><p class="su-note"><span>Ask the household owner to invite <b>${esc(email)}</b> from Household settings. Then check here.</span></p></div>`;
  }
  if (mode === "household") {
    el.innerHTML = `<form id="fHousehold" class="ob-auth" novalidate data-suggest="${esc(((app.session && app.session.user.user_metadata) || {}).name ? app.session.user.user_metadata.name + "’s budget" : "My budget")}">${suFrame({ stage: 1, done: 0, back: false, body,
      foot: `<div class="su-foot"><p class="su-sub" id="suWhy" aria-live="polite" hidden></p><button class="su-btn" type="submit" disabled>Continue</button><button class="su-btn ob-join-act" type="button" data-auth="recheck" hidden>Check for my invitation</button><button class="su-link" type="button" data-auth="signout">Sign out</button></div>` })}</form>`;
    lastAuMode = mode;
    const t = el.querySelector("#obTitle"); if (t) t.focus({ preventScroll: true });
    return;
  }
  /* Everything else: one layout. Top: Back where there's somewhere to go back to. Then a heading, a line
     only where it helps, the form with one main button, and the other routes as quiet links underneath. */
  const signinLinks = `<div class="au-links"><button class="au-link" type="button" data-auth="codein">Email me a sign-in ${what()} instead</button></div>`;
  let back = "", foot = "";
  if (mode === "setup") body = `<h1>Almost there</h1><p class="au-lead">This app isn’t connected to its database yet. Open <code class="k">js/config.js</code>, paste your Supabase project URL and anon key, and upload it again.</p>`;
  else if (mode === "welcome") {
    body = welcomeHTML();
    foot = `<div class="au-acts"><button class="au-btn" type="button" data-auth="signup" data-welcome-done>Get started</button><button class="au-btn quiet" type="button" data-auth="signin" data-welcome-done>Sign in</button></div>`;
  }
  else if (mode === "signin" && me && me.email) {
    const ini = esc(((me.name || me.email || "?").trim()[0] || "?").toUpperCase());
    body = `<h1>Welcome back${me.name ? ", " + esc(me.name) : ""}</h1>${m}
    <form id="fSignin" class="au-form"><input type="hidden" name="email" value="${esc(me.email)}">
    <div class="au-who"><span class="au-ini" aria-hidden="true">${ini}</span><span class="au-who-t">${esc(me.email)}</span><button class="au-link sm" type="button" data-auth="notme">Not ${me.name ? esc(me.name) : "you"}?</button></div>
    <input type="text" name="username" value="${esc(me.email)}" autocomplete="username" hidden>
    ${auField("siPw", "Password", auPass("siPw", "current-password"))}
    <div class="au-row-end"><button class="au-link sm" type="button" data-auth="forgot">Forgot password?</button></div>
    <button class="au-btn" type="submit">Sign in</button></form>${oauthButtons()}${signinLinks}`;
  }
  else if (mode === "signin") {
    back = auBack("welcome");
    body = `<h1>Welcome back</h1>${m}
    <form id="fSignin" class="au-form">${auField("siEmail", "Email", auEmail("siEmail"))}
    ${auField("siPw", "Password", auPass("siPw", "current-password"))}
    <div class="au-row-end"><button class="au-link sm" type="button" data-auth="forgot">Forgot password?</button></div>
    <button class="au-btn" type="submit">Sign in</button></form>${oauthButtons()}${signinLinks}`;
    foot = `<p class="au-switch">New to Moni Money? <button class="au-link" type="button" data-auth="signup">Create an account</button></p>`;
  }
  else if (mode === "signup") {
    back = me ? "" : auBack("welcome");
    body = `<h1>Create your account</h1><p class="au-lead">Then we’ll set up your budget together. It takes about three minutes.</p>${m}
    <form id="fSignup" class="au-form">${auField("suName", "First name", `<input class="au-input" id="suName" type="text" name="name" autocomplete="given-name" autocapitalize="words" required>`)}
    ${auField("suEmail", "Email", auEmail("suEmail"))}
    ${auField("suPw", "Password", auPass("suPw", "new-password", true), "At least 8 characters.")}
    <button class="au-btn" type="submit">Create account</button></form>${oauthButtons()}`;
    foot = `<p class="au-switch">Already have an account? <button class="au-link" type="button" data-auth="signin">Sign in</button></p>`;
  }
  else if (mode === "codein") {
    back = auBack("signin");
    body = `<h1>Sign in with ${EMAIL_CODES ? "a code" : "an email link"}</h1><p class="au-lead">We’ll email you a ${what()}. No password needed.</p>${m}
    <form id="fCodeIn" class="au-form">${auField("ciEmail", "Email", auEmail("ciEmail", (pending() && pending().email) || (me && me.email) || ""))}
    <button class="au-btn" type="submit">Email me a ${what()}</button></form>`;
    foot = `<div class="au-links"><button class="au-link" type="button" data-auth="signin">Sign in with a password</button></div>`;
  }
  else if (mode === "verify") {
    const p = pending() || {}, wait = Math.max(0, Math.ceil(((p.until || 0) - Date.now()) / 1000));
    body = `<span class="au-mark" aria-hidden="true">${MAIL}</span>` + (EMAIL_CODES ? `<h1>Check your email</h1><p class="au-lead">We sent an email to <b>${esc(p.email || "")}</b>. Enter the code from it here, or open the link in it. It can take a minute to arrive.</p>${m}
    <form id="fVerify" class="au-form" novalidate>${auField("vCode", "Code from the email", `<input class="au-input otp" id="vCode" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" required aria-describedby="otpHelp" spellcheck="false">`)}
      <small class="au-help" id="otpHelp">Numbers only. You can paste the whole code.</small>
      <button class="au-btn" type="submit">Verify</button></form>`
    : `<h1>Check your email</h1><p class="au-lead">We sent an email to <b>${esc(p.email || "")}</b>. Tap the link in it to ${p.kind === "signup" ? "confirm your email and carry on" : "sign in"}. It can take a minute to arrive, so check your spam folder too.</p>${m}
    <p id="vWait" class="au-note">Open it on this device for the quickest way back in.</p>`);
    foot = `<div class="au-links"><button class="au-link" type="button" data-auth="resend"${wait ? " disabled" : ""}>${wait ? `Send a new ${what()} (${wait}s)` : `Send a new ${what()}`}</button>
      <button class="au-link" type="button" data-auth="${p.kind === "email" ? "codein" : "signup"}" data-forget="1">Use a different email</button>
      <button class="au-link" type="button" data-auth="signin" data-forget="1">${p.kind === "signup" ? "Already confirmed? Sign in" : "Back to sign in"}</button></div>`;
  }
  else if (mode === "loadfail") {
    body = `<h1>Something went wrong</h1>${m}<button class="au-btn" type="button" data-auth="recheck">Try again</button>`;
    foot = `<div class="au-links"><button class="au-link" type="button" data-auth="signout">Sign out</button></div>`;
  }
  else if (mode === "forgot") {
    back = auBack("signin");
    body = `<h1>Reset your password</h1><p class="au-lead">We’ll email you a link to choose a new one.</p>${m}
    <form id="fForgot" class="au-form">${auField("fpEmail", "Email", auEmail("fpEmail", (me && me.email) || ""))}
    <button class="au-btn" type="submit">Send reset link</button></form>`;
  }
  else if (mode === "check") {
    body = `<span class="au-mark" aria-hidden="true">${MAIL}</span><h1>Check your email</h1><p class="au-lead">${esc(msg || "")}</p>`;
    foot = `<div class="au-links"><button class="au-link" type="button" data-auth="signin">Back to sign in</button></div>`;
  }
  else if (mode === "newpass") body = `<h1>Choose a new password</h1><p class="au-lead">Then you’ll go straight to your budget.</p>${m}
    <form id="fNewpass" class="au-form">${auField("npPw", "New password", auPass("npPw", "new-password", true), "At least 8 characters.")}
    <button class="au-btn" type="submit">Save password</button></form>`;
  else if (mode === "outdated") body = outdatedHTML();
  // a gentle entrance when moving between these screens (not on a re-render of the same one, and never with Reduce Motion)
  const enter = lastAuMode && lastAuMode !== mode && !calm();
  lastAuMode = mode;
  el.innerHTML = `<div class="au" data-au="${mode}"${enter ? " data-enter" : ""}><div class="au-top">${back}</div><div class="au-body">${body}</div>${foot ? `<div class="au-foot">${foot}</div>` : ""}</div>`;
  const first = mode === "welcome" ? el.querySelector("#obTitle") : el.querySelector('form input:not([type="hidden"]):not([hidden])') || el.querySelector(".au-body h1");
  if (first) { if (first.tagName === "H1") first.tabIndex = -1; first.focus({ preventScroll: true }); }
  if (mode === "verify") tickResend(); // a wait from an earlier "send a new code" carries on after a refresh
  if (AU_NAV.includes(mode) && !(history.state && history.state.au)) try { history.replaceState({ ...(history.state || {}), au: mode }, ""); } catch (_) {}
}
/* Browser Back moves between the signed-out screens (welcome, sign in, create account, reset, email link). */
const AU_NAV = ["welcome", "signin", "signup", "forgot", "codein"];
function auHistory(mode) {
  if (!AU_NAV.includes(mode)) return;
  try { history.pushState({ au: mode }, "", location.pathname + location.search); } catch (_) {}
}

const authMsg = (text, kind) => { const m = $("#authMsg"); if (m) { m.className = "msg " + (kind || "err"); m.textContent = text; } };
export function friendly(err) {
  const t = (err && (err.message || err.error_description)) || "Something went wrong.";
  if (/invalid login credentials/i.test(t)) return "That email and password don’t match.";
  if (/email not confirmed/i.test(t)) return "Confirm your email first: open the link we sent you, then sign in.";
  if (/already registered|already exists/i.test(t)) return "There’s already an account with that email. Try signing in instead.";
  if (/rate limit|too many/i.test(t)) return "Too many attempts for now. Wait a few minutes and try again.";
  if (/failed to fetch|network/i.test(t)) return "Can’t reach the server. Check your connection and try again.";
  if (/should be different from the old/i.test(t)) return "That’s your current password. Choose a different one.";
  if (/token has expired|otp_expired|invalid.*(otp|token)|token.*invalid/i.test(t)) return "That code didn’t work, or it has expired. Check it, or request a new one.";
  if (/after \d+ seconds?/i.test(t)) return `Please wait a moment before asking for another ${what()}.`;
  if (isAuthError(err)) return "Your session has expired. Please sign in again.";
  if (/provider is not enabled|unsupported provider/i.test(t)) return "That way of signing in isn’t available right now. Use your email instead.";
  return t;
}
async function busy(form, fn) {
  const b = form.querySelector('button[type="submit"]'); const old = b.textContent; b.disabled = true; b.textContent = "One moment…";
  try { await fn(); } finally { if (b.isConnected) { b.disabled = false; b.textContent = old; } }
}

/* ---------- households ---------- */
async function loadMembers(householdId, userId) {
  let { data, error } = await app.sb.from("household_members").select("user_id, display_name, email, role, person_id").eq("household_id", householdId).order("joined_at");
  const personLinks = !error;
  if (error && /person_id|42703|column/i.test(`${error.code} ${error.message}`)) ({ data, error } = await app.sb.from("household_members").select("user_id, display_name, email, role").eq("household_id", householdId).order("joined_at"));
  const prof = offlineProfile();
  if (error && (!isNetworkError(error) || prof?.user.id !== userId)) throw error;
  return { members: error ? prof.members?.[householdId] || [] : data || [], personLinks };
}
async function loadHouseholds(scope) {
  const userId = app.meId, epoch = authEpoch;
  // Phase 8: each household's look comes too. Until the database has it, ask for the name alone.
  const current = () => epoch === authEpoch && userId === app.meId && (!scope || scope.current());
  const read = fields => {
    const query = sb => sb.from("household_members").select(fields).eq("user_id", userId).order("joined_at");
    return scope ? scope.request(query) : query(app.sb);
  };
  let { data, error } = await read("household_id, role, households(name, appearance)");
  if (!current()) return null;
  if (error && /appearance|42703|column/i.test(`${error.code} ${error.message}`)) ({ data, error } = await read("household_id, role, households(name)"));
  if (!current()) return null;
  if (error) {
    const prof = offlineProfile();
    if (isNetworkError(error) && prof && prof.user.id === app.meId && prof.households) { app.households = prof.households; return app.households; }
    throw error;
  }
  app.households = (data || []).map(r => ({ id: r.household_id, role: r.role, name: (r.households && r.households.name) || "Our budget",
    look: (r.households && r.households.appearance && typeof r.households.appearance === "object") ? r.households.appearance : {} }));
  return app.households;
}

function stopStore() {
  const store = app.store;
  app.store = null;
  if (store) store.stop();
}

function clearHouseholdView() {
  endSetup();
  if ($("#sheet").open) $("#sheet").close();
  if ($("#dlg").open) $("#dlgNo").click();
  closePop();
  closeDrawer({ focus: false });
  app.household = null; app.members = []; app.hasData = false; app.loaded = false; app.role = null; app.canWrite = false;
  app.state = blankBudget();
  app.snapshots = null; app.compareId = null; app.pgSel = null; app.snapshotsOffline = false;
  resetUndo(); resetReminders();
  $("#app").replaceChildren();
  showConn("");
}

const legacyWarnings = new Set();
/* ---------- a budget saved by a newer app (Phase 13C.2) ----------
   This copy of the app doesn't open, change or save it (see NewerFormatError in model/schema.js).
   Instead: say so plainly, offer the update, and let you open another household or sign out. */
let outdatedHH = null;
function outdatedHTML() {
  const hh = outdatedHH || {}, others = (app.households || []).filter(h => h.id !== hh.id);
  const kept = hh.kept ? "<p class=\"au-lead\">Changes on this device that hadn’t saved yet are kept here. They weren’t sent, so the budget isn’t affected.</p>" : "";
  const tried = updateTriedRecently() ? `<div class="msg info" id="authMsg" role="status">A newer version hasn’t reached this device yet. It can take a few minutes to be published. Check your connection and try again shortly.</div>` : "";
  return `<h1 id="outdatedTitle">Time to update Moni Money</h1>
    <p class="au-lead"><b>${esc(hh.name || "This budget")}</b> was saved by a newer version of Moni Money. To keep it safe, this version won’t open or change it. Nothing has been lost.</p>
    ${kept}${tried}
    <button class="au-btn" type="button" data-auth="update">Update now</button>
    <div class="au-links">${others.map(h => `<button class="au-link" type="button" data-auth="openhh" data-id="${esc(h.id)}">Open ${esc(h.name)} instead</button>`).join("")}
    <button class="au-link" type="button" data-auth="signout">Sign out</button></div>`;
}
function showOutdated(hh, kept) {
  outdatedHH = { id: hh.id, name: hh.name, kept: !!kept || hasDeviceBudgetDrafts(app.meId, hh.id) };
  showAuth("outdated");
  const t = $("#outdatedTitle"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}

/** Clear the last view before loading the next one, and publish only if it is still current. */
async function openHH(id) {
  const hh = app.households.find(h => h.id === id);
  if (!hh || !app.meId) return false;
  const previous = app.store, previousName = app.household?.name;
  const pending = previous?.hasUnsaved();
  if (pending && !previous.keepPending()) {
    toast("Your changes haven’t saved to this device. Keep this budget open and try again.");
    return false;
  }
  const opening = ++householdOpen, epoch = authEpoch, userId = app.meId;
  stopStore();
  clearHouseholdView();
  livePaused = false; lastSavedMeta = null;
  app.saveErrShown = false;
  showLoading(hh.id);
  const stillOpening = () => opening === householdOpen && epoch === authEpoch && app.meId === userId;
  let membership;
  try { membership = await loadMembers(hh.id, userId); }
  catch (error) { if (!stillOpening()) return false; throw error; }
  if (!stillOpening()) return false;
  const role = membership.members.find(member => member.user_id === userId)?.role;
  if (!role) throw new Error("You no longer have access to this household");
  const canWrite = role === "editor" || role === "owner";
  const current = () => stillOpening() && app.store === store;
  const store = createStore({
    sb: app.sb, userId, householdId: hh.id, sessionId: sessionIdentity(app.session), canWrite, isCurrent: current,
    setState: s => { app.state = s; },
    onStatus: (st, info) => {
      app.saveStatus = st;
      if (st === "saving") setStatus("Saving…", "wait");
      else if (st === "saved") { app.saveErrShown = false; showSaved(info); setupSaved(hh.id); }
      else if (st === "offline") setStatus("Offline", "offline", "You’re offline. Changes are kept on this phone and will sync when you’re back online.");
      else if (st === "error") {
        const ro = /view-only/i.test(info?.message || "");
        const msg = ro ? "Your access changed. Your unsaved edits are kept on this device." : "Your last change didn’t save yet.";
        setStatus("Couldn’t save", "off", msg);
        if (!app.saveErrShown) { app.saveErrShown = true; toast(msg); }
      }
    },
    onRemote: applyRemoteView,
    onSaved: rememberChange,
    onDenied: error => {
      if (/not a member|view.only|permission/i.test(error.message || "")) {
        reloadHouseholds(hh.id).catch(() => {});
      }
    },
    // Someone saved this budget with a newer app while it was open here: stop, and ask to update.
    onOutdated: () => queueMicrotask(() => {
      if (!current()) return;
      const kept = store.hasUnsaved();
      stopStore();
      clearHouseholdView();
      showOutdated(hh, kept);
    }),
  });
  app.store = store;
  let loaded;
  try {
    loaded = await store.load();
  } catch (error) {
    if (!current()) return false;
    stopStore();
    if (isNewerFormatError(error)) { showOutdated(hh); return true; } // handled: never "create another household"
    throw error;
  }
  if (!current()) return false;
  app.household = { id: hh.id, name: hh.name, look: hh.look || {} };
  hh.role = role; app.role = role; app.canWrite = canWrite;
  app.members = membership.members; app.personLinks = membership.personLinks;
  try { localStorage.setItem(lastHHKey(), hh.id); } catch (_) {}
  document.body.classList.remove("signed-out"); $("#auth").hidden = true;
  app.loaded = true;
  app.offline = loaded.offline;
  saveOfflineProfile();
  purgeDrafts({ keepUser: userId }); // (Phase 13C.1) never anyone else's unfinished setup on this device
  if (loaded.state) {
    app.state = loaded.state; app.hasData = true; // a budget that exists is never sent through setup
    // (13C.1.1) a setup that was queued on this phone is kept until the server has a budget, then dropped
    const srv = store.serverCopy();
    if (srv && srv.people && Object.keys(srv.people).length) clearDraft(userId, hh.id);
  } else {
    const me = app.members.find(m => m.user_id === userId);
    app.state = blankBudget({ name: me?.display_name || "" });
    if (canWrite) startSetup(); else startWaiting();
  }
  render();
  if (loaded.offline) {
    app.saveStatus = "offline";
    setStatus("Offline", "offline", "You’re offline. Changes are kept on this phone and will sync when you’re back online.");
    showConn(OFFLINE_MSG);
  } else if (loaded.repaired && canWrite && !loaded.upgraded && !loaded.resumed) {
    store.schedule(); // (13C.3) re-marks the format only; nothing to tell anyone
  } else if ((loaded.upgraded || loaded.resumed) && canWrite) {
    store.schedule();
    toast(loaded.resumed ? "Saving your pending changes…" : "Your budget was upgraded. A backup of the old one is kept when it saves.");
  } else {
    app.saveStatus = "saved";
    showSaved(loaded.meta && { by: loaded.meta.updated_by, at: loaded.meta.updated_at });
  }
  if (pending && previous.householdId !== hh.id) toast(`Pending edits for ${previousName} are kept on this device. Reopen that budget to finish syncing.`);
  else if (previousName && previous.householdId !== hh.id) toast(`Switched to ${hh.name}`);
  if ((hasLegacyBudgetDraft(hh.id) || hasLegacyAccountDraft(hh.id)) && !legacyWarnings.has(hh.id)) {
    legacyWarnings.add(hh.id);
    toast("This device has pending edits from before the update. They were kept aside because their account can’t be verified.");
  }
  if (loaded.held) toast("Some edits made on this device before an app update couldn’t be applied safely. They’re kept on this device and weren’t sent.");
  else if (hasDeviceBudgetDrafts(userId, hh.id)) {
    if (!canWrite) toast("This budget has unsaved edits on this device. An editor role is required to sync them.");
    else if (!loaded.resumed && !loaded.upgraded) toast("This budget has pending edits in another tab. Reopen that tab to finish syncing them.");
  }
  loadSnapshots();
  loadReminders();
  openFromHash();
  if (app.openPaydayFromHash) app.openPaydayFromHash();
  if (!app.offline) { ensureMonthly(); liveSubscribe(); }
  return true;
}

/* ---------- live updates (Phase 9C.2) ----------
   When the live connection drops (on iPhone it usually does when the app goes to the background), it
   no longer puts a banner in the page that pushes everything down. The header's status dot turns
   amber instead, and tapping it explains and offers to reconnect. The app also reconnects by itself
   when it comes back to the front or back online, and fetches anything it missed. Saving doesn't use
   the live connection, so a failed save is still shown loudly (see onStatus). */
let livePaused = false, lastSavedMeta = null;
function liveSubscribe() {
  if (!app.store || app.offline) return;
  const store = app.store;
  store.subscribe(status => {
    if (store !== app.store) return; // a household we've since left
    if (status === "SUBSCRIBED") {
      showConn(navigator.onLine === false ? OFFLINE_MSG : "");
      if (livePaused) { livePaused = false; store.catchUp().catch(() => {}); refreshLive(); }
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
      if (status === "CLOSED" && !livePaused && document.visibilityState === "visible" && navigator.onLine !== false) return; // closed on purpose (switching household)
      livePaused = true; refreshLive();
    }
  });
}
function refreshLive() { if (app.saveStatus === "saved" || !app.saveStatus) showSaved(lastSavedMeta); }
function reconnectLive() { if (livePaused && app.household && navigator.onLine !== false) liveSubscribe(); }

/** Re-read which households you're in (after creating, leaving or being removed), then open one. */
async function reloadHouseholds(preferId, scope) {
  const list = await loadHouseholds(scope);
  if (!list || (scope && !scope.current())) return false;
  if (!list.length) { closeHousehold(); showAuth("household"); return false; }
  return openHH(pickHousehold(list, preferId));
}
/** Which household to open: the one asked for, else the one open now, else the last one used here, else the first. */
function pickHousehold(list, preferId) {
  let last = null; try { last = localStorage.getItem(lastHHKey()); } catch (_) {}
  return [preferId, app.household && app.household.id, last].find(id => id && list.some(h => h.id === id)) || list[0].id;
}

async function switchHousehold(id) {
  if (app.household?.id === id) return;
  try {
    await openHH(id);
  } catch (e) {
    showAuth("loadfail", friendly(e));
  }
}

async function enterApp() {
  const epoch = authEpoch, userId = app.session?.user.id;
  if (!userId || entering === epoch) return;
  entering = epoch;
  const current = () => epoch === authEpoch && app.session?.user.id === userId;
  const sb = app.sb;
  try {
    showLoading();
    app.meId = userId;
    await sb.rpc("accept_invites");
    if (!current()) return;
    await sb.rpc("sync_my_profile");
    if (!current()) return;
    rememberMe();
    if (recovering) { showAuth("newpass"); return; }
    clearPending();
    await reloadHouseholds();
  } catch (e) {
    if (!current()) return;
    if (isAuthError(e)) showAuth("signin", "Your session has expired. Please sign in again.");
    else showAuth("loadfail", isNetworkError(e) ? "We couldn’t connect. Check your connection and try again." : "We couldn’t load your household. Try again.");
  } finally { if (entering === epoch) entering = null; }
}

/** Close whatever household is open (its budget, history, reminders), but stay signed in.
    Phase 7A fix: this used to also forget who you are (app.meId), so a brand-new person on the
    "Create household" screen had no id: after creating a household the app looked for "households
    belonging to nobody", found none, and showed the same screen again (and a second tap made a
    second household). Only signing out forgets who you are now. */
function closeHousehold() {
  clearBank();
  householdOpen++;
  stopStore();
  clearHouseholdView();
  app.households = [];
}
function teardown() { closeHousehold(); app.meId = null; }
function clearSignedOutDevice() {
  try { localStorage.removeItem(OFFLINE); } catch (_) {}
  clearDeviceCopies();
}

let signingOut = false;
export async function signOut() {
  if (signingOut) return;
  const store = app.store, userId = app.meId, id = app.household?.id, epoch = authEpoch;
  if (store?.hasUnsaved() && !store.busy()) await store.flushNow();
  if (store !== app.store || userId !== app.meId) return;
  const pending = store?.hasUnsaved() || (userId && hasDeviceBudgetDrafts(userId));
  if (pending) {
    const kept = !store || store.keepPending();
    const message = kept
      ? "Some edits haven’t reached the server. They’ll stay on this device for this account. Sign out?"
      : "Some edits couldn’t be saved to this device. Sign out and discard those unsaved edits?";
    if (!confirm(message)) return;
  }
  signingOut = true;
  stopStore();
  clearHouseholdView();
  purgeDrafts(); // Phase 13C.1: an unfinished setup goes the moment you choose to sign out (shared phones)
  showLoading(null, "plain"); // signing out: nothing of the budget, not even its shape
  try {
    await disablePush();
    if (epoch !== authEpoch) return;
    const { error } = await app.sb.auth.signOut();
    if (error) throw error;
    clearSignedOutDevice();
  } catch (e) {
    if (userId === app.meId) {
      try { await reloadHouseholds(id); }
      catch (_) { showAuth("loadfail", "We couldn’t reopen your budget. Try again."); }
      toast(friendly(e));
    }
  } finally { signingOut = false; }
}

/* ---------- creating your first household (Phase 7A) ----------
   One tap, one household. Before creating, it checks whether you already have one (an earlier tap may
   have worked even though we never heard back), and after creating it confirms the household is really
   there and opens it. Every path ends in the setup guide or a clear message: never an endless spinner.
   create_household() makes the household, your owner membership and its empty budget in one database
   transaction, so there's never half a household. */
let creating = false;
async function loadHouseholdsWithin(ms) { return withTimeout(loadHouseholds(), ms); }
/** Look for your household(s) and open one. true if one was opened. */
async function openIfAny(preferId, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const list = await loadHouseholdsWithin(15000);
      if (list?.length) return openHH(pickHousehold(list, preferId));
    } catch (e) { if (isAuthError(e)) throw e; }
    if (i < tries - 1) await sleep(700 * (i + 1));
  }
  return false;
}
/** The household's suggested name: "Sam’s budget", or "Sam & Alex" for two. */
function suggestName(f, mode) {
  const me = (f.querySelector('[name="me"]').value || "").trim(), them = (f.querySelector('[name="them"]').value || "").trim();
  if (mode === "with") return me && them ? `${me} & ${them}` : "Our budget";
  return me ? `${me}’s budget` : f.dataset.suggest;
}
async function createHousehold(form, name) {
  if (creating) return;
  creating = true;
  const b = form.querySelector('button[type="submit"]'), label = b.textContent;
  b.disabled = true; b.textContent = "Creating your household…"; authMsg("", "info");
  try {
    if (await openIfAny(null, 1)) return; // already have one: open it, don't make another
    let res;
    try { res = await withTimeout(app.sb.rpc("create_household", { p_name: name }), 20000); } catch (e) { res = { error: e }; }
    if (res.error) {
      if (isAuthError(res.error)) { showAuth("signin", "Your session has expired. Please sign in again."); return; }
      if (res.error.timeout || isNetworkError(res.error)) {
        authMsg("Checking whether your household was created…", "info");
        if (await openIfAny(null)) return;
        authMsg("We couldn’t reach the server, so your household may not have been created. Check your connection, then tap Create household again.");
        return;
      }
      authMsg(friendly(res.error)); return;
    }
    if (await openIfAny(res.data)) return; // created, and it's there: on to the setup guide
    authMsg("Your household was created, but we couldn’t open it yet. Tap “check again” below.");
  } catch (e) {
    if (isAuthError(e)) showAuth("signin", "Your session has expired. Please sign in again.");
    else authMsg("We couldn’t finish setting up your household. Please try again.");
  } finally {
    creating = false;
    if (b.isConnected) { b.disabled = false; b.textContent = label; }
  }
}

/* ---------- email codes (Phase 7A) ----------
   kind "signup": confirming a new account (the same email also has a link).
   kind "email": signing in with a code instead of a password (existing accounts only).
   Supabase checks the code; we only move on once it has signed you in. */
let verifying = false;
async function verifyCode(form, token) {
  const p = pending(); if (!p) { showAuth("signin"); return; }
  if (verifying) return;
  if (token.length < 6) { authMsg("Enter the whole code from the email."); return; }
  verifying = true;
  const b = form.querySelector('button[type="submit"]'); b.disabled = true; b.textContent = "Checking…";
  try {
    const { data, error } = await withTimeout(app.sb.auth.verifyOtp({ email: p.email, token, type: p.kind === "email" ? "email" : "signup" }), 20000);
    if (error) {
      authMsg(p.kind === "signup" && /expired|invalid/i.test(error.message || "") ? friendly(error) + " If you already opened the link in the email, your email is confirmed: sign in instead." : friendly(error));
      const inp = form.querySelector(".otp"); if (inp) { inp.select(); }
      return;
    }
    if (data && data.session) { clearPending(); showLoading(); } // signed in: the app opens from here
  } catch (e) { authMsg(e && e.timeout ? "We couldn’t connect. Check your connection and try again." : friendly(e)); }
  finally { verifying = false; if (b.isConnected) { b.disabled = false; b.textContent = "Verify"; } }
}
/** Ask for another code. Any waiting time comes from Supabase's own limit, never a guess. */
async function resendCode(btn) {
  const p = pending(); if (!p || btn.disabled) return;
  btn.disabled = true; btn.textContent = "Sending…";
  const opts = { emailRedirectTo: here() };
  const { error } = p.kind === "email"
    ? await app.sb.auth.signInWithOtp({ email: p.email, options: { ...opts, shouldCreateUser: false } })
    : await app.sb.auth.resend({ type: "signup", email: p.email, options: opts });
  const wait = error && /after (\d+) seconds?/i.exec(error.message || "");
  if (wait) setPending({ until: Date.now() + Number(wait[1]) * 1000 });
  showAuth("verify", error && !(p.kind === "email" && /signups? not allowed|not found/i.test(error.message || "")) ? friendly(error) : `A new ${what()} is on its way. It can take a minute to arrive.`, error && !/signups? not allowed|not found/i.test(error.message || "") ? "err" : "info");
  if (wait) tickResend();
}
let tick = null;
function tickResend() {
  clearInterval(tick);
  tick = setInterval(() => {
    const p = pending(), b = document.querySelector('[data-auth="resend"]');
    if (!p || !b) { clearInterval(tick); return; }
    const left = Math.max(0, Math.ceil(((p.until || 0) - Date.now()) / 1000));
    b.disabled = left > 0; b.textContent = left ? `Send a new ${what()} (${left}s)` : `Send a new ${what()}`;
    if (!left) clearInterval(tick);
  }, 1000);
}

/** Opened with no connection and no usable sign-in: use the copy kept on this device. */
async function enterOffline(prof) {
  app.session = { user: prof.user, offline: true };
  useAccentOf(prof.user);
  app.meId = prof.user.id;
  try { await reloadHouseholds(); } catch (_) { showAuth("signin", "You’re offline, and this budget isn’t saved on this device yet. Connect to sign in."); return; }
  if (app.session?.user.id === prof.user.id && app.offline) showConn(OFFLINE_MSG);
}

export function initAuth(sb) {
  app.sb = sb;
  app.signOut = signOut;
  app.friendly = friendly;
  app.reloadHouseholds = reloadHouseholds;
  app.switchHousehold = switchHousehold;
  app.rememberMe = rememberMe;
  app.forgetMe = forgetMe;
  document.addEventListener("submit", async e => {
    const f = e.target; if (!f.id || !/^f[A-Z]/.test(f.id)) return; e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries());
    if (f.id === "fSignin") await busy(f, async () => { const { error } = await sb.auth.signInWithPassword({ email: v.email.trim(), password: v.password }); if (error) authMsg(friendly(error)); });
    if (f.id === "fSignup") await busy(f, async () => {
      const { data, error } = await sb.auth.signUp({ email: v.email.trim(), password: v.password, options: { data: { name: v.name.trim(), accent: NEW_USER_ACCENT }, emailRedirectTo: here() } });
      if (error) return authMsg(friendly(error));
      if (!data.session) { startPending(v.email.trim(), "signup"); showAuth("verify"); }
    });
    if (f.id === "fForgot") await busy(f, async () => { const { error } = await sb.auth.resetPasswordForEmail(v.email.trim(), { redirectTo: here() }); if (error) return authMsg(friendly(error)); showAuth("check", `If there’s an account for ${v.email.trim()}, a reset link is on its way.`); });
    if (f.id === "fNewpass") await busy(f, async () => { const { error } = await sb.auth.updateUser({ password: v.password }); if (error) return authMsg(friendly(error)); recovering = false; toast("Password updated"); enterApp(); });
    if (f.id === "fHousehold") {
      if (!v.obmode || v.obmode === "join") return;
      // your first name (and theirs) before anything is created
      const need = [["me", !(v.me || "").trim(), "Add your first name"], ["them", v.obmode === "with" && !(v.them || "").trim(), "Add their first name"], ["name", !(v.name || "").trim(), "Give your household a name"]];
      let firstBad = null;
      for (const [k, bad, msg] of need) {
        const inp = f.querySelector(`[name="${k}"]`), box = inp && inp.closest(".su-field"); if (!box) continue;
        box.classList.toggle("bad", bad); box.querySelector(".su-err")?.remove();
        if (bad) { inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", inp.id + "e"); box.insertAdjacentHTML("beforeend", `<p class="su-err" id="${inp.id}e"><span>${msg}</span></p>`); firstBad = firstBad || inp; }
        else { inp.removeAttribute("aria-invalid"); inp.removeAttribute("aria-describedby"); }
      }
      if (firstBad) { firstBad.focus(); return; }
      keepNames(app.meId, { mode: v.obmode, me: v.me.trim(), others: v.obmode === "with" ? [v.them.trim()] : [] });
      await createHousehold(f, v.name.trim());
    }
    if (f.id === "fVerify") await verifyCode(f, (v.code || "").replace(/\D/g, ""));
    if (f.id === "fCodeIn") await busy(f, async () => {
      const email = v.email.trim();
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: here() } });
      // Never say whether an account exists: "no such user" looks the same as success. Rate limits and connection problems are real, so say those.
      if (error && (/rate limit|too many|after \d+ seconds|failed to fetch|network/i.test(error.message || ""))) return authMsg(friendly(error));
      startPending(email, "email"); showAuth("verify", `If there’s an account for ${email}, a ${what()} is on its way.`, "info");
    });
  });
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-auth]"); if (!a) return;
    const m = a.dataset.auth;
    if (a.dataset.welcomeDone !== undefined) markWelcome();
    if (a.dataset.forget) clearPending();
    if (m === "resend") { resendCode(a); return; }
    if (m === "signout") signOut();
    else if (m === "update") { a.disabled = true; a.textContent = "Checking for an update…"; updateApp(); }
    else if (m === "openhh") switchHousehold(a.dataset.id);
    else if (m === "recheck") enterApp();
    else if (m === "notme") { forgetMe(); showAuth("signin"); }
    else { showAuth(m); auHistory(m); }
  });
  // Browser Back between the signed-out screens (only while signed out: it never reaches into the app)
  window.addEventListener("popstate", e => {
    const to = e.state && e.state.au;
    if (!to || app.session || $("#auth").hidden || !$("#auth .au")) return;
    showAuth(to);
  });
  // Show / hide password (the field keeps its value, its place and the keyboard)
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-pw]"); if (!b) return;
    const inp = b.parentElement.querySelector("input"); if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    b.setAttribute("aria-pressed", String(show)); b.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
  // Setup step 1: show the name box for "just me" / "with someone", the invitation note for "joining"
  document.addEventListener("change", e => {
    const r = e.target; if (r.name !== "obmode" || !r.closest("#fHousehold")) return;
    const f = r.closest("#fHousehold"), join = r.value === "join", nameIn = f.querySelector('[name="name"]');
    f.querySelector(".ob-name").hidden = join; f.querySelector(".ob-join").hidden = !join;
    f.querySelector(".ob-them").hidden = r.value !== "with";
    f.querySelector('button[type="submit"]').hidden = join; f.querySelector('button[type="submit"]').disabled = join;
    f.querySelector(".ob-join-act").hidden = !join;
    if (!join && !nameIn.dataset.edited) nameIn.value = suggestName(f, r.value);
  });
  document.addEventListener("input", e => {
    const f = e.target.closest && e.target.closest("#fHousehold"); if (!f) return;
    if (e.target.name === "name") { e.target.dataset.edited = "1"; return; }
    if (e.target.name === "me" || e.target.name === "them") { // "Sam & Alex", until you type your own
      const nameIn = f.querySelector('[name="name"]'), mode = (f.querySelector('input[name="obmode"]:checked') || {}).value;
      if (!nameIn.dataset.edited && mode) nameIn.value = suggestName(f, mode);
    }
  });
  // Google / Apple: leaves for the provider and comes back here signed in (or with an error, handled on return)
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-oauth]"); if (!b || b.disabled) return;
    b.disabled = true; const old = b.innerHTML; b.textContent = "Opening " + PROVIDERS[b.dataset.oauth] + "…";
    beginAccentRegistration();
    const { error } = await sb.auth.signInWithOAuth({ provider: b.dataset.oauth, options: { redirectTo: here() } });
    if (error) { b.disabled = false; b.innerHTML = old; authMsg(friendly(error)); }
  });
  // Pasting or auto-filling the whole code (iPhone offers it from Mail/Messages) verifies straight away
  document.addEventListener("input", e => {
    const el = e.target; if (!el.matches || !el.matches("#fVerify .otp")) return;
    const digits = el.value.replace(/\D/g, "").slice(0, 10); if (digits !== el.value) el.value = digits;
    if (digits.length >= 6 && e.inputType !== "insertText" && e.inputType !== "deleteContentBackward") el.form.requestSubmit();
  });

  window.addEventListener("offline", () => { if (app.household) showConn(OFFLINE_MSG); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reconnectLive(); });
  // the amber dot: what it means, and a way to reconnect now
  document.addEventListener("click", e => {
    const ss = e.target.closest && e.target.closest("#saveState.paused"); if (!ss) return;
    e.preventDefault(); e.stopPropagation();
    openPop(ss, `<div class="live-pop"><b>Live updates paused</b><p>Your changes still save. Changes other people make may not show until it reconnects.</p><button class="btn primary small" type="button" data-live="retry">Reconnect</button></div>`, b => { if (b.dataset.live === "retry") { closePop(); reconnectLive(); } }, { label: "Live updates" });
  }, true);
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#saveState.paused")) { e.preventDefault(); e.target.click(); } });
  window.addEventListener("online", () => {
    if (app.session && app.session.offline) { location.reload(); return; } // sign in properly now; offline edits are kept and sent
    if (app.offline && app.household) { reloadHouseholds(app.household.id).then(updateUndo).catch(() => {}); return; } // fetch the latest, merge offline edits
    showConn(""); reconnectLive();
  });

  if (/type=recovery/.test(location.hash)) recovering = true;
  const cbErr = callbackError();
  loadProviders();
  showLoading();
  sb.auth.onAuthStateChange((event, s) => {
    // Invalidate the old identity synchronously. Auth API calls and UI work stay outside the SDK callback.
    const next = s?.user.id || null;
    const sessionId = s && sessionIdentity(s);
    if (event === "SIGNED_OUT" || (s && (next !== observedUser || (sessionId && sessionId !== observedSession)))) {
      clearBank();
      observedUser = next;
      observedSession = sessionId;
      authEpoch++;
    }
    const epoch = authEpoch;
    setTimeout(() => {
      if (epoch !== authEpoch) return;
      if (event === "SIGNED_OUT") {
        app.session = null;
        teardown(); clearSignedOutDevice(); resetAccent(); showAuth("signin");
        return;
      }
      const replacedSession = !!app.session && !!s && appliedAuthEpoch !== epoch;
      if (replacedSession) { teardown(); clearSignedOutDevice(); }
      appliedAuthEpoch = epoch;
      if (event === "PASSWORD_RECOVERY") { recovering = true; app.session = s; showAuth("newpass"); return; }
      if (!s) {
        if (event !== "INITIAL_SESSION") return;
        const prof = offlineProfile();
        if (navigator.onLine === false && prof) { enterOffline(prof); return; }
        if (cbErr) { showAuth("signin", cbErr); return; }
        if (pending()) { showAuth("verify"); return; } // refreshed (or came back) while waiting for the email code
        showAuth("signin"); return;
      }
      const wasSignedIn = !!app.session && !replacedSession; app.session = s;
      useAccentOf(s.user); // your own colour (or the default), never the last person's
      if (event === "USER_UPDATED") rememberMe();
      if (!recovering && !wasSignedIn) enterApp();
    }, 0);
  });
}
