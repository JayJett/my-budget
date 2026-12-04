/* Phase 13C.1.1: loading screens (skeletons).

   While the app works out who you are and opens a household, it shows the SHAPE of the screen that's
   coming (grey blocks where the header, the main figure, a button and a few rows will be), instead of a
   logo and "Loading…". The shapes hold no data at all: no names, no amounts, nothing from the household
   you were looking at before, so switching households can never flash someone else's numbers.

   The states are kept apart on purpose:
     loading           this skeleton (role="status": screen readers hear one short line, not the shapes)
     taking too long   the same skeleton plus a plain message and Try again (after STALL_MS): a skeleton
                       never sits there for ever hiding a problem
     failed            the "Something went wrong" screen with Try again (auth.js, mode "loadfail")
     offline           the cached budget with the Offline status (auth.js), or the stall message's
                       offline wording if nothing could be opened yet
     sign-in needed    the sign-in screens
     empty             setup (onboarding.js)
   Nothing waits on purpose: the skeleton is replaced the moment the real screen is ready.

   Motion: a slow, soft fade (opacity only, so it's cheap to draw), switched off by the device's Reduce
   Motion setting and by the app's own (css/indigo.css). index.html has a copy of the "app" skeleton so
   it shows from the very first paint; tests/browser check the copy matches. */

export const STALL_MS = 12000;
const b = (w, h, cls = "") => `<i class="sk-b${cls ? " " + cls : ""}" style="--w:${w};--h:${h}px"></i>`;
const row = () => `<div class="sk-row">${b("40px", 40, "sk-c")}<div class="sk-col">${b("46%", 12)}${b("28%", 10)}</div>${b("64px", 14)}</div>`;
const card = inner => `<div class="sk-card">${inner}</div>`;

const SHAPES = {
  /** Home (and the first paint, before we know where you're going). */
  app: () => `<div class="sk-top">${b("36px", 36, "sk-c")}<div class="sk-col">${b("38%", 12)}${b("22%", 10)}</div>${b("36px", 36, "sk-c")}</div>
    <div class="sk-hero">${b("34%", 12)}${b("58%", 34)}${b("100%", 8, "sk-pill")}<div class="sk-split">${b("100%", 34)}${b("100%", 34)}${b("100%", 34)}</div></div>
    ${b("100%", 52, "sk-btn")}
    ${card(row() + row() + row())}
    <div class="sk-nav">${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}</div>`,
  /** Any other tab: a title, a summary, a list. */
  page: () => `<div class="sk-top">${b("36px", 36, "sk-c")}<div class="sk-col">${b("38%", 12)}${b("22%", 10)}</div>${b("36px", 36, "sk-c")}</div>
    ${b("44%", 26)}${b("100%", 40, "sk-pill")}
    ${card(b("30%", 12) + b("52%", 30) + b("100%", 8, "sk-pill"))}
    ${card(row() + row() + row() + row())}
    <div class="sk-nav">${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}${b("28px", 28, "sk-c")}</div>`,
  /** Setup, when an unfinished setup is about to be resumed. */
  setup: () => `<div class="sk-steps">${b("100%", 6, "sk-pill")}${b("100%", 6, "sk-pill")}${b("100%", 6, "sk-pill")}${b("100%", 6, "sk-pill")}${b("100%", 6, "sk-pill")}</div>
    ${b("72%", 30)}${b("90%", 14)}
    <div class="sk-field">${b("30%", 12)}${b("100%", 52, "sk-box")}</div>
    <div class="sk-field">${b("24%", 12)}${b("100%", 52, "sk-box")}</div>
    <div class="sk-field">${b("34%", 12)}${b("100%", 52, "sk-box")}</div>
    <div class="sk-foot">${b("100%", 52, "sk-btn")}</div>`,
  /** Signing out, or anything without a destination yet. */
  plain: () => `${b("52%", 28)}${b("80%", 14)}${b("100%", 52, "sk-box")}${b("100%", 52, "sk-btn")}`,
};
export const KINDS = Object.keys(SHAPES);
const SAY = { app: "Loading your budget", page: "Loading your budget", setup: "Loading your setup", plain: "Loading" };

/** The skeleton for a screen. Static markup only: no data from any household. */
export function skeletonHTML(kind = "app") {
  const k = SHAPES[kind] ? kind : "app";
  return `<div class="sk sk-${k}" role="status" aria-live="polite" data-sk="${k}"><span class="sr-only">${SAY[k]}…</span><div class="sk-in" aria-hidden="true">${SHAPES[k]()}</div>
    <div class="sk-slow" hidden><p class="sk-slow-t"></p><button class="su-btn" type="button" data-sk-retry>Try again</button></div></div>`;
}

/** Show a skeleton in `el`. If it's still there after STALL_MS, say so and offer Try again. */
export function showSkeleton(el, kind, { stallMs = STALL_MS, retry = () => location.reload() } = {}) {
  el.innerHTML = skeletonHTML(kind);
  armStall(el, { stallMs, retry });
}
/** (Also used for the copy in index.html, which is already on screen.) */
export function armStall(el, { stallMs = STALL_MS, retry = () => location.reload() } = {}) {
  const sk = el.querySelector(".sk"); if (!sk) return;
  const t = setTimeout(() => {
    if (!sk.isConnected || el.hidden) return; // the real screen arrived: nothing to say
    const off = navigator.onLine === false;
    sk.querySelector(".sk-slow-t").textContent = off
      ? "You’re offline, and this budget isn’t saved on this device yet. Connect to the internet, then try again."
      : "This is taking longer than usual. Check your connection, then try again.";
    sk.querySelector(".sk-slow").hidden = false;
    sk.classList.add("stalled");
    sk.querySelector("[data-sk-retry]").addEventListener("click", () => retry(), { once: true });
  }, stallMs);
  sk._stall = t;
}
