/* A payday first, followed by the two separate questions about the budget. All
   displayed values come from the existing Home model and expense coverage model. */
import { app, readOnly, TAB_HASH } from "../ctx.js";
import { esc } from "../dom.js";
import { money } from "../../model/format.js";
import { WORDS } from "../../model/periods.js";
import { parseDate } from "../../model/util.js";
import { paydays, planStatus } from "../../model/home.js";
import { shortfallFix } from "../../model/rebalance.js";
import { coverage, commitments } from "../../model/intelligence.js";
import { primaryFinding } from "../insight-view.js";
import { readiness } from "../../model/readiness.js";
import { ring } from "../primitives.js";

const icon = path => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
const FORWARD = icon('<path d="m9 6 6 6-6 6"/>');

const fullDate = new Intl.DateTimeFormat("en-NZ", { weekday:"long", day:"numeric", month:"long" });
const DAY3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = { format: d => DAY3[d.getDay()] + " " + d.getDate() + " " + MON3[d.getMonth()] }; // "Thu 10 Dec"
const when = d => d === 0 ? "Today" : d === 1 ? "Tomorrow" : "In " + d + " days";
// Phase 13A: amounts as the rest of the app shows them (cents only when there are some)
const amount = v => money(v);
const per = (C, annual) => amount(C.v(annual)) + " " + WORDS[app.state.viewAs].per;
const label = person => person.name || "Unnamed person";

function linkAttrs(go, { person, click, id } = {}) {
  return 'data-home-go="' + go + '"' + (person && !readOnly() ? ' data-home-person="' + esc(person) + '"' : "")
    + (click && !readOnly() ? ' data-home-click="' + esc(click) + '"' : "") + (id ? ' data-home-act="' + esc(id) + '"' : "");
}

const ini = p => esc((label(p).trim().charAt(0) || "?").toUpperCase());
const avatar = p => '<span class="mx-av" style="--c:' + personColour(p) + '" aria-hidden="true">' + ini(p) + '</span>';
const personColour = p => p && p.colour ? 'var(--c-' + esc(p.colour) + ', var(--accent))' : 'var(--accent)';

/* Phase 14 (14A.1): the next payday as one ring. The ring is how much of that pay has a plan (the Budget
   tab's own share for that person, C.tot.pct); the gap is what's still unplanned. Nothing is worked out
   again: planned = pay × its allocated share, the same figure Budget shows. */
function payCard(S, next, same) {
  if (!next) {
    const cta = readOnly() ? "" : '<button type="button" class="ind-primary" ' + linkAttrs("budget", { person:S.people[0]?.id }) + '>Add your pay</button>';
    return '<section class="ho-empty ho-pay mx-hero"><p class="mx-label">Payday</p><h2 class="mx-h">No regular pay yet</h2><p class="mx-sub">Enter take-home pay to see your next payday.</p>' + cta + '</section>';
  }
  if (!next.date) {
    const cta = readOnly() ? "" : '<button type="button" class="ind-primary" ' + linkAttrs("budget", { person:next.id }) + '>Set a payday</button>';
    return '<section class="ho-empty ho-pay mx-hero"><p class="mx-label">Your pay</p><h2 class="mx-h">No payday set</h2><p class="mx-sub">' + esc(label(next)) + ' · ' + amount(next.pay) + ' take-home pay</p>' + cta + '</section>';
  }
  const share = Number(next.pct) || 0, planned = next.pay * Math.min(share, 1), left = next.pay - planned, over = share > 1.00005 ? next.pay * (share - 1) : 0;
  const multi = S.people.length > 1;
  const plan = over > 0.004 ? '<span class="n">' + amount(next.pay) + '</span> planned · <span class="n mx-warn">' + amount(over) + ' over</span>'
    : left > 0.004 ? '<span class="n">' + amount(planned) + '</span> planned · <span class="n mx-warn">' + amount(left) + ' unplanned</span>'
    : 'Every dollar planned';
  const ringHTML = ring([{ value: Math.min(share, 1), color: over > 0.004 ? "var(--mx-warn)" : "var(--accent)" }], 1, {
    size: 216, stroke: 12, track: left > 0.004 ? "color-mix(in srgb, var(--mx-warn) 50%, transparent)" : "var(--mx-track)",
    center: '<div><p class="ind-amount ho-big mx-fig">' + amount(next.pay) + '</p><p class="ho-date">' + (multi ? esc(label(next)) + ' · ' : '') +
      '<time datetime="' + esc(next.date) + '" title="' + esc(fullDate.format(parseDate(next.date))) + '">' + esc(shortDate.format(parseDate(next.date))) + '</time></p></div>' });
  const peers = same.map(person => '<button class="ind-row mx-line" type="button" data-pb-open="' + esc(person.id) + '">' + avatar(person) +
    '<span class="mx-nm">' + esc(label(person)) + '<small>Also paid that day</small></span><b class="mx-amt">' + amount(person.pay) + '</b></button>').join("");
  return '<section class="ho-pay mx-hero" aria-labelledby="hoPayT">' +
    '<h2 class="mx-label ho-kicker" id="hoPayT">Next payday · <span class="ho-count">' + esc(when(next.inDays)) + '</span></h2>' +
    '<div class="ho-ring">' + ringHTML + '</div>' +
    '<p class="ho-plan">' + plan + '</p>' + readyLine(S, next) +
    '<button class="ind-primary ho-pb" type="button" data-pb-open="' + esc(next.id) + '">Plan payday</button>' +
    (peers ? '<div class="ho-peers">' + peers + '</div>' : "") + '</section>';
}

/** Phase 13B: is the plan ready for payday? One quiet line; tapping it opens the Playbook, which lists
    what's left. The facts are the household's (model/readiness.js), the same ones Budget uses. */
function readyLine(S, next) {
  const R = readiness(S, app.C, app.today), n = R.items.length;
  const icon = n ? '<span class="ho-ready-ic warn" aria-hidden="true">!</span>' : '<span class="ho-ready-ic" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  const text = n ? (n === 1 ? "1 thing to finish before payday" : n + " things to finish before payday") : "Ready for payday";
  return '<button type="button" class="ho-ready' + (n ? " todo" : "") + '" data-pb-open="' + esc(next.id) + '">' + icon + '<span>' + text + '</span>' + (n ? FORWARD : "") + '</button>';
}

/* Alerts: only what needs doing. A plan that's fine says nothing (Phase 14: no "all good" cards). */
function alertRow(title, sub, attrs, tag = "button") {
  return '<' + tag + ' class="ind-row mx-line mx-alert"' + (tag === "button" ? ' type="button" ' + attrs : '') + '><span class="mx-dot" aria-hidden="true"></span>' +
    '<span class="mx-nm">' + esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (tag === "button" ? '<span class="ind-chevron">' + FORWARD + '</span>' : '') + '</' + tag + '>';
}
function coverageRow(S, C) {
  const cv = coverage(S, C), todo = commitments(S, C).incompleteIds;
  const known = C.incTotal > 0 && ["covered", "even", "short", "nobudget"].includes(cv.state);
  const warning = cv.state === "short" || cv.state === "nobudget";
  if (!known) {
    const finding = primaryFinding(S, C);
    if (!finding || finding.level === "good" || !finding.t) return "";
    if (!finding.act) return alertRow(finding.t, finding.s, "", "div");
    return alertRow(finding.t, finding.s, linkAttrs(finding.act.go, { ...finding.act, id:finding.id }));
  }
  if (!warning && !todo.length) return "";
  const title = cv.state === "short" ? "Expenses are over budget" : cv.state === "nobudget" ? "Expenses have no budget yet" : "Some expenses need amounts";
  const sub = cv.state === "short" ? per(C, cv.short) + " short" : cv.state === "nobudget" ? per(C, cv.planned) + " planned"
    : (todo.length === 1 ? "1 expense still to check" : todo.length + " expenses still to check");
  const fix = cv.state === "short" && !readOnly() && shortfallFix(S, C) ? { go: "budget", click:'[data-rb-open="fix"]', id:"short" }
    : cv.state === "nobudget" && cv.allocation ? { go: "budget", click: '[data-edit-acc="' + CSS.escape(cv.allocation.id) + '"]' }
    : todo.length ? { go:"spending", click:'[data-edit-sp="' + CSS.escape(todo[0]) + '"]' } : { go: "spending" };
  return '<div class="ho-coverage">' + alertRow(title, sub, linkAttrs(readOnly() ? "spending" : fix.go, readOnly() ? {} : fix)) + '</div>';
}
/** Pay without a plan, beyond what the payday ring already shows (so the same amount is never said twice). */
function allocationRow(C, next) {
  const status = planStatus(C);
  if (status.k === "none" || status.k === "ok") return "";
  if (status.k === "left" && next) {
    const others = C.people.filter(p => p.id !== next.id && p.annual > 0 && p.annual - C.tot.amt[p.id] > 0.5);
    if (!others.length) return "";
  }
  const title = status.k === "over" ? "Pay is overallocated" : "Pay still to allocate";
  return alertRow(title, per(C, status.k === "over" ? status.over : status.left), 'data-home-go="budget"');
}
function otherPaydays(people) {
  if (!people.length) return "";
  return '<section class="ho-group"><h2 class="sr-only">' + (people.length === 1 && people[0].date ? "Later payday" : "Other paydays") + '</h2>' +
    people.map(p => '<button class="ind-row mx-line" type="button" data-pb-open="' + esc(p.id) + '">' + avatar(p) + '<span class="mx-nm">' + esc(label(p)) + '</span>' +
      '<span class="mx-when">' + (p.date ? esc(shortDate.format(parseDate(p.date))) : "No payday yet") + '</span><b class="mx-amt">' + amount(p.pay) + '</b></button>').join("") + '</section>';
}
function homeHTML() {
  const S = app.state, C = app.C, [next, ...rest] = paydays(S, C, app.today);
  const same = next?.date ? rest.filter(p => p.date === next.date) : [];
  const alerts = coverageRow(S, C) + allocationRow(C, next);
  return '<div class="home mx-page" id="homeRoot"><h1 class="sr-only ho-title">Home</h1>' + payCard(S, next, same) +
    '<div class="ho-list">' + otherPaydays(rest.filter(p => !same.includes(p))) +
    (alerts ? '<section class="ho-alerts" aria-label="Needs attention">' + alerts + '</section>' : '') + '</div></div>';
}
export function view() { return homeHTML(); }
export function fill() {
  const root = document.getElementById("homeRoot");
  if (!root || !app.C) return;
  root.outerHTML = homeHTML();
}

/** Follow a link only while its originating household and destination are current. */
export function initHome() {
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-home-go]");
    if (!b) return;
    const { homeGo:tab, homePerson:person, homeClick:selector } = b.dataset;
    const store = app.store;
    const go = "#" + TAB_HASH[tab];
    const current = () => store?.isActive() && app.store === store && location.hash === go;
    const then = () => {
      if (!current() || readOnly()) return;
      if (person) import("../budget-sheets.js").then(m => { if (current() && !readOnly()) m.openPersonSheet(person, { focusName:false }); });
      else if (selector) {
        // Phase 14B: creating things moved to the + button, which carries the same hooks outside #app
        const fab = document.querySelector("#fab:not([hidden])");
        const target = document.querySelector("#app " + selector.split(",").map(s => s.trim()).join(", #app ")) || (fab && fab.matches(selector) ? fab : null);
        if (target) target.click();
      }
    };
    if (location.hash === go) { then(); return; }
    location.hash = go;
    if (person || selector) setTimeout(then, 30);
  });
}
