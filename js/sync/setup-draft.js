/* Phase 13C.1: an unfinished setup, kept on this device so a refresh or a dropped connection doesn't
   lose it. It's a convenience, not a backup: it isn't secure storage, it never leaves this device, and
   it can't be picked up on another phone.

   The rules:
   - One draft per person per household, keyed AND checked by both: a draft is only ever read back for
     the same signed-in person and the same household it was written for.
   - It holds only what setup asks (names, pay, bills, account names and balances, the plan). Never a
     password, email code, login, account number or anything from the sign-in session.
   - It's thrown away: after 7 days, once setup is saved, when anyone signs out on this device, and
     (when someone signs in) any draft that belongs to somebody else.
   - Small: anything over 64 KB isn't kept. */
import { DRAFT_V } from "../model/setup.js";

export const DRAFT_PREFIX = "mb-setup-v1-";
const NAMES_PREFIX = "mb-setup-names-v1-";
export const DRAFT_DAYS = 7;
const MAX_BYTES = 64 * 1024;
const enc = s => encodeURIComponent(String(s || ""));
export const draftKey = (user, hh) => DRAFT_PREFIX + enc(user) + ":" + enc(hh);
const local = () => { try { return globalThis.localStorage || null; } catch (_) { return null; } };
const session = () => { try { return globalThis.sessionStorage || null; } catch (_) { return null; } };
const keysOf = st => { try { return Object.keys(st); } catch (_) { return []; } };

/* Only the fields setup uses are ever written (nothing else can ride along). */
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o && k in o).map(k => [k, o[k]]));
function onlySetup(D) {
  return {
    ...pick(D, ["v", "stage", "done", "mode", "noBills", "pct", "basis"]),
    people: (D.people || []).map(p => pick(p, ["id", "name", "pay", "freq", "payday", "later", "src"])),
    bills: (D.bills || []).map(b => pick(b, ["id", "key", "name", "type", "amount", "period"])),
    accounts: (D.accounts || []).map(a => pick(a, ["id", "name", "type", "balance", "owner"])),
    none: pick(D.none || {}, ["bank", "invest", "debts"]),
    dest: D.dest || {},
  };
}

/** The draft for this person and household, or null (none, expired, damaged, or not theirs). */
export function loadDraft(user, hh, { now = Date.now(), st = local() } = {}) {
  if (!user || !hh || !st) return null;
  const key = draftKey(user, hh);
  let rec = null;
  try { rec = JSON.parse(st.getItem(key) || "null"); } catch (_) { rec = null; }
  if (!rec) return null;
  const fresh = typeof rec.saved === "number" && rec.saved <= now + 6e4 && now - rec.saved < DRAFT_DAYS * 864e5;
  const theirs = rec.user === user && rec.hh === hh;
  const usable = rec.draft && rec.draft.v === DRAFT_V && Array.isArray(rec.draft.people) && rec.draft.people.length;
  if (!fresh || !theirs || !usable) { try { st.removeItem(key); } catch (_) {} return null; }
  return rec.draft;
}

/** Keep the draft. Returns false when it couldn't be kept (storage full or off, or too big). */
export function saveDraft(user, hh, D, { now = Date.now(), st = local() } = {}) {
  if (!user || !hh || !st || !D) return false;
  try {
    const s = JSON.stringify({ user, hh, saved: now, draft: onlySetup(D) });
    if (s.length > MAX_BYTES) return false;
    st.setItem(draftKey(user, hh), s);
    return true;
  } catch (_) { return false; }
}

export function clearDraft(user, hh, { st = local() } = {}) {
  try { if (st && user && hh) st.removeItem(draftKey(user, hh)); } catch (_) {}
}

/** Throw away setup drafts: everyone's (keepUser empty: signing out), or everyone else's and any
    that are out of date (keepUser: someone signed in). Also the names typed on the first screen. */
export function purgeDrafts({ keepUser = null, now = Date.now(), st = local(), ss = session() } = {}) {
  const mine = keepUser ? DRAFT_PREFIX + enc(keepUser) + ":" : null;
  for (const key of keysOf(st)) {
    if (!key.startsWith(DRAFT_PREFIX)) continue;
    let keep = false;
    if (mine && key.startsWith(mine)) {
      try { const rec = JSON.parse(st.getItem(key)); keep = rec && rec.user === keepUser && typeof rec.saved === "number" && now - rec.saved < DRAFT_DAYS * 864e5; } catch (_) {}
    }
    if (!keep) try { st.removeItem(key); } catch (_) {}
  }
  const myNames = keepUser ? NAMES_PREFIX + enc(keepUser) : null;
  for (const key of keysOf(ss)) if (key.startsWith(NAMES_PREFIX) && key !== myNames) try { ss.removeItem(key); } catch (_) {}
}

/* The names typed on the first screen ("Sam", "Alex"), for this tab only, until the household exists. */
export function keepNames(user, v, { ss = session() } = {}) {
  try { if (ss && user) ss.setItem(NAMES_PREFIX + enc(user), JSON.stringify({ mode: v.mode, me: String(v.me || "").slice(0, 40), others: (v.others || []).map(x => String(x || "").slice(0, 40)) })); } catch (_) {}
}
export function takeNames(user, { ss = session() } = {}) {
  try {
    const k = NAMES_PREFIX + enc(user), v = JSON.parse(ss.getItem(k) || "null");
    ss.removeItem(k);
    return v && (v.mode === "solo" || v.mode === "with") ? v : null;
  } catch (_) { return null; }
}
