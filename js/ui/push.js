/* Reminders on this phone or computer ("push notifications"), one device at a time.

   Turning them on: the browser asks permission, then makes a "subscription" (an address at Apple's or
   Google's push service, plus keys only this device holds), which is saved with save_push_subscription.
   The daily reminders function sends there (see supabase/functions/send-reminders), and sw.js shows it.
   The public half of the app's signing key comes from that function, so there's nothing to configure here. */
import { app } from "./ctx.js";
import { sessionIdentity } from "../sync/store.js";

const FN = "send-reminders";
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

/** Can this device get notifications? { ok } or { ok: false, why: "ios-home" | "unsupported" | "denied" }. */
export function pushSupport() {
  const has = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIOS() && !installed()) return { ok: false, why: "ios-home" }; // iPhone/iPad: only from the Home Screen app
  if (!has) return { ok: false, why: "unsupported" };
  if (Notification.permission === "denied") return { ok: false, why: "denied" };
  return { ok: true };
}

/** A short name for this device, shown in the list of devices: "iPhone · Safari". */
export function deviceLabel(ua = navigator.userAgent) {
  const dev = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad"
    : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android phone" : "Android tablet") : /Macintosh/.test(ua) ? "Mac"
    : /Windows/.test(ua) ? "Windows computer" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux computer" : "This device";
  const br = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return (installed() ? `${dev} · app` : br ? `${dev} · ${br}` : dev).slice(0, 60);
}

const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("The app isn’t fully installed on this device yet. Reload the page and try again.")), 8000))]);

/** This device's current subscription, if notifications are on here. */
export async function currentSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  try { const reg = await ready(); return await reg.pushManager.getSubscription(); } catch (_) { return null; }
}

/** The function's message for a failed call ("Phone notifications aren't set up yet", "Wait a minute…"). */
async function fnError(error) {
  try { const b = await error.context.json(); if (b && b.error) return b.error; } catch (_) {}
  return /fetch|network/i.test((error && error.message) || "") ? "Can’t reach the server. Check your connection and try again." : "Something went wrong. Try again in a moment.";
}
const b64ToBytes = s => { const t = s.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "=".repeat((4 - t.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };

// Push is per account, even when the household changes. Pin follow-up RPCs to
// the authenticated session that opened the permission/subscription workflow.
function pushContext(store = null) {
  const { sb, session } = app;
  const user = session?.user.id, id = sessionIdentity(session);
  const current = () => !!user && app.sb === sb && app.session?.user.id === user &&
    sessionIdentity(app.session) === id && (!store || store.isActive());
  const check = () => { if (!current()) throw new Error("Your sign-in changed. Open Reminder settings and try again."); };
  async function token() {
    check();
    const { data, error } = await sb.auth.getSession();
    check();
    if (error) throw new Error("Couldn’t verify this sign-in. Check your connection and try again.");
    if (data.session?.user.id !== user || !data.session.access_token ||
        sessionIdentity(data.session) !== id) throw new Error("Your sign-in changed. Open Reminder settings and try again.");
    return data.session.access_token;
  }
  async function rpc(name, params) {
    const bearer = await token();
    check();
    return sb.rpc(name, params).setHeader("Authorization", "Bearer " + bearer);
  }
  return { sb, current, check, token, rpc };
}

export function sameDeviceEndpoint(a, b) {
  const displayKey = value => {
    try {
      const url = new URL(value);
      if (url.hostname === "fcm.googleapis.com" && url.pathname.startsWith("/fcm/send/")) {
        url.pathname = "/wp/" + url.pathname.slice("/fcm/send/".length);
      }
      return url.href.replace(/%[a-f0-9]{2}/gi, s => s.toUpperCase());
    } catch (_) { return value; }
  };
  return !!a && !!b && displayKey(a) === displayKey(b);
}

const detachError = "The browser didn’t confirm notifications were disconnected. The existing registration was kept. Try again from the original account.";
const cleanupError = "This browser disconnected, but we couldn’t remove the old device registration. When online, remove it in Reminder settings for the original account.";

async function withPushTimeout(operation, message) {
  let timer;
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), 8000);
    })]);
  } finally { clearTimeout(timer); }
}

async function disconnect(manager, sub, context) {
  context.check();
  try {
    const detached = await withPushTimeout(sub.unsubscribe(), detachError);
    if (!detached || await withPushTimeout(manager.getSubscription(), detachError)) throw new Error(detachError);
  } catch (_) { throw new Error(detachError); }
  context.check();
}

async function forgetDetached(context, endpoint) {
  context.check();
  if (navigator.onLine === false || app.session.offline) throw new Error(cleanupError);
  try {
    const { error } = await withPushTimeout(context.rpc("forget_push_subscription", { p_endpoint: endpoint }), cleanupError);
    if (error) throw new Error(cleanupError);
  } catch (_) { throw new Error(cleanupError); }
  context.check();
}

/** Turn notifications on for this device. Throws a friendly message if it can't. */
export async function enablePush() {
  const s = pushSupport(); if (!s.ok) throw new Error(s.why === "denied" ? "Notifications are blocked for this app in your settings." : "This device can’t get notifications here.");
  const context = pushContext(app.store);
  const { data, error } = await context.sb.functions.invoke(FN, { body: { publicKey: true } });
  context.check();
  if (error || !data || !data.publicKey) throw new Error(error ? await fnError(error) : "Phone notifications aren’t set up yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "Notifications were blocked. To turn them on later, allow them for this app in your device or browser settings." : "Notifications weren’t allowed, so nothing changed.");
  const reg = await ready();
  let sub = await reg.pushManager.getSubscription();
  context.check();
  if (sub && !sameKey(sub, data.publicKey)) {
    await context.token();
    await disconnect(reg.pushManager, sub, context);
    await forgetDetached(context, sub.endpoint);
    sub = null;
  }
  if (!sub) {
    await context.token();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.publicKey) });
  }
  context.check();
  const j = sub.toJSON();
  const { error: savedError } = await context.rpc("save_push_subscription", {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_label: deviceLabel(),
  });
  context.check();
  if (!savedError) return;
  if (savedError.code === "PT409") {
    await context.token();
    await disconnect(reg.pushManager, sub, context);
    throw new Error("This browser’s old subscription was disconnected. Tap “Turn on for this device” again to register it for this account.");
  }
  if (savedError.code === "PT429") throw new Error("Device registration limit reached. Try again later.");
  if (savedError.code === "PT422") throw new Error(
    savedError.message === "You have 10 registered devices. Remove one before adding another."
      ? savedError.message : "This push provider isn’t supported on this device. Your reminders still appear under the bell.",
  );
  if (savedError.code === "PT400") throw new Error("This device’s notification details are invalid. Turn notifications off and on again.");
  throw new Error("Couldn’t register notifications. Check your connection and try again.");
}
function sameKey(sub, publicKey) {
  try {
    const k = sub.options && sub.options.applicationServerKey; if (!k) return true;
    const a = new Uint8Array(k), b = b64ToBytes(publicKey);
    return a.length === b.length && a.every((x, i) => x === b[i]);
  } catch (_) { return true; }
}

/** Turn notifications off for this device (also used when signing out, so the next person doesn't get yours). */
export async function disablePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const context = pushContext();
  if (!context.current()) return;
  let manager, sub;
  try {
    manager = (await ready()).pushManager;
    sub = await withPushTimeout(manager.getSubscription(), detachError);
  } catch (_) { throw new Error(detachError); }
  context.check();
  if (!sub) return;
  if (navigator.onLine !== false && !app.session.offline) await withPushTimeout(context.token(), detachError);
  await disconnect(manager, sub, context);
  await forgetDetached(context, sub.endpoint);
}

/** Your devices with notifications on: [{ id, label, created_at, endpoint }]. */
export async function myDevices() {
  const { data, error } = await app.sb.from("push_subscriptions").select("id, label, created_at, endpoint").order("created_at");
  if (error) throw error;
  return data || [];
}
export async function removeDevice(id) {
  const { error } = await app.sb.from("push_subscriptions").delete().eq("id", id);
  if (error) throw error;
}

/** "Send a test" to your devices. Returns a sentence to show. */
export async function sendTest() {
  const { data, error } = await app.sb.functions.invoke(FN, { body: { test: true } });
  if (error) throw new Error(await fnError(error));
  if (!data.sent && data.suppressed) return "This device registration can’t receive notifications. Turn notifications off and on again. Your reminders still appear under the bell.";
  if (!data.sent) return (data.unreachable || data.gone) ? "That device is no longer reachable. Turn notifications off and on again." : "The test didn’t go through. Try again in a minute.";
  return `Test sent to ${data.sent === 1 ? "your device" : `${data.sent} devices`}. It should arrive in a few seconds.`;
}
