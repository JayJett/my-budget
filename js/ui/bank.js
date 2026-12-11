import { classify, common, plansFor, prepare, summary } from "../model/bank.js";
import { esc } from "./dom.js";

const cash = cents => (cents / 100).toLocaleString("en-NZ", { style: "currency", currency: "NZD" });
const date = new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "short", timeZone: "Pacific/Auckland" });

export async function bankView(body, app, C, rows, user, plan) {
  const active = () => body.isConnected && app.session?.user?.id === user && app.household?.id === plan;
  const plans = plansFor(C.sp);
  const table = () => app.sb.from("bank_category_rules");
  const owner = { user_id: user, plan_id: plan };
  const [items, saved] = await Promise.all([
    Promise.all(rows.map(t => prepare(t, user, plan))),
    table().select("match_key,category").match(owner)
  ]);
  if (!active()) return;
  if (saved.error) { body.textContent = "Couldn’t read your private rules. Reopen to retry."; return; }
  const rules = new Map(saved.data.map(r => [r.match_key, r.category]));
  const categories = [...new Set([...common, ...items.map(t => t.category), "Uncategorised"])].sort();
  const name = k => plans.find(p => p.key === k)?.name ?? k.slice(2);
  body.removeAttribute("role");
  body.innerHTML = `<div class="bk-overview"></div>
    <div class="bk-tools"><input type="search" aria-label="Search transactions" placeholder="Search transactions">
    <select aria-label="Category"></select></div>
    <p role="status"></p><div class="bk-list"></div>`;
  const [overview, tools, status, list] = body.children;
  const [search, filter] = tools.children;
  const group = (select, title, entries) => {
    const g = document.createElement("optgroup");
    g.label = title;
    for (const [key, label] of entries) g.append(new Option(label, key));
    if (g.children.length) select.append(g);
  };
  let busy = false;
  function render(message = "") {
    const all = items.map(t => ({ ...t, ...classify(t, plans, rules) }));
    const s = summary(all, plans);
    const difference = s.target - s.out;
    const review = t => t.amount < 0 && t.key === "c:Uncategorised";
    const count = all.filter(review).length;
    const open = overview.querySelector("details")?.open;
    overview.innerHTML = `<div class="bk-summary">
      <div class="bk-line"><span>ASB outgoings</span><span>Planned expenses</span></div>
      <div class="bk-line"><strong>${cash(s.out)}</strong><strong>${cash(s.target)}</strong></div>
      <progress max="${Math.max(s.target,s.out,1)}" value="${s.out}"></progress>
      <b>${!s.target ? "No regular expenses planned" : !difference ? "On plan" : cash(Math.abs(difference)) + (difference < 0 ? " over plan" : " below plan")}</b>
      <p>Private ASB debits vs ${C.multi ? "household" : "your"} expenses prorated over 30 days. Transfers and credits excluded.</p>
      <details ${open ? "open" : ""}><summary>Spending by expense</summary>
      <div class="bk-line"><small>Expense</small><small>Actual / planned</small></div>
      ${s.lines.map(p => `<div class="bk-line"><span>${esc(p.name)}</span><b>${cash(p.actual)} / ${cash(p.target)}</b></div>`).join("")}
      <div class="bk-line"><span>Outside expense lines</span><b>${cash(s.unmatched)}</b></div>
      <p>Choose a transaction and assign it to a planned expense to match it. Totals above always cover the full period.</p></details></div>
      <button type="button" class="btn small ghost" data-review>${filter.value === "review" ? "Show all" : "Review uncategorised debits (" + count + ")"}</button>`;
    overview.querySelector("button").onclick = () => {
      if (busy) return;
      search.value = "";
      filter.value = filter.value === "review" ? "" : "review";
      render();
    };
    const previous = filter.value;
    filter.replaceChildren(new Option("All categories", ""), new Option("Needs review", "review"), new Option("My corrections", "rules"), new Option("Outside expense lines", "outside"));
    const used = [...new Set(all.map(t => t.key))];
    group(filter, "Planned expenses", used.filter(k => k.startsWith("p:")).map(k => [k,name(k)]));
    group(filter, "Categories", used.filter(k => k.startsWith("c:")).sort().map(k => [k,name(k)]));
    filter.value = [...filter.options].some(o => o.value === previous) ? previous : "";
    const match = t => !filter.value || (filter.value === "review" ? review(t) :
      filter.value === "rules" ? rules.has(t.single) || rules.has(t.repeat) :
      filter.value === "outside" ? t.amount < 0 && t.key.startsWith("c:") && t.key !== "c:Transfer" : t.key === filter.value);
    const filtered = all.filter(t => match(t) && (t.label + " " + t.account).toLowerCase().includes(search.value.trim().toLowerCase()));
    status.textContent = message + filtered.length + " results · " + cash(summary(filtered, plans).out) + " out";
    list.innerHTML = filtered.map((t,i) => `<button type="button" class="bk-item" data-row="${i}">
      <span class="bk-line"><b>${esc(t.label)}</b><b>${cash(t.amount)}</b></span>
      <span class="bk-line"><small>${date.format(new Date(t.date))} · ${esc(t.account)}</small><small>${esc(name(t.key))} ›</small></span>
      ${t.source === "Akahu" ? "" : "<small>" + t.source + "</small>"}</button>`).join("") || "<p>No matching transactions.</p>";
    list.onclick = e => {
      const row = e.target.closest("[data-row]");
      if (row && !busy) edit(row, filtered[Number(row.dataset.row)]);
    };
  }
  function edit(row, t) {
    list.querySelector(".bk-edit")?.remove();
    const editor = document.createElement("div");
    editor.className = "bk-edit";
    const canRepeat = !rules.has(t.single) && t.repeat && t.category !== "Transfer";
    const affected = items.filter(x => x.repeat === t.repeat && x.category !== "Transfer" && (x.single === t.single || !rules.has(x.single))).length;
    editor.innerHTML = `<select aria-label="Assign category"></select>
      ${canRepeat ? '<label><input type="checkbox" checked> Remember for this merchant or exact description (' + affected + ' now and future matches)</label>' : ""}
      <div class="bk-line"><button type="button" class="btn small" data-save>Save</button><button type="button" class="btn small ghost" data-cancel>Cancel</button></div>
      ${rules.has(t.single) ? '<button type="button" class="btn small ghost" data-reset>Reset this transaction</button>' : ""}
      ${rules.has(t.repeat) ? '<button type="button" class="btn small ghost" data-forget>Forget matching rule</button>' : ""}
      <small role="status"></small>`;
    row.after(editor);
    const select = editor.querySelector("select");
    if (t.amount < 0) group(select, "Planned expenses", plans.map(p => [p.key,p.name]));
    group(select, "Categories", categories.map(c => ["c:" + c,c]));
    select.value = t.key;
    select.focus({ preventScroll: true });
    editor.scrollIntoView({ block: "nearest" });
    editor.querySelector("[data-cancel]").onclick = () => editor.remove();
    async function save(key, value) {
      if (!active() || busy) return;
      busy = search.disabled = filter.disabled = true;
      editor.inert = true;
      const note = editor.querySelector("small");
      note.textContent = "Saving…";
      const record = { ...owner, match_key: key };
      try {
        const result = value ? await table().upsert({ ...record, category: value }).select("match_key").single()
          : await table().delete().match(record).select("match_key").single();
        if (result.error) throw result.error;
        if (!active()) return;
        if (value) rules.set(key, value); else rules.delete(key);
        render(value ? "Saved. " : "Reset. ");
      } catch {
        note.textContent = "Couldn’t save. Please try again.";
      } finally {
        busy = search.disabled = filter.disabled = false;
        editor.inert = false;
      }
    }
    editor.querySelector("[data-save]").onclick = () => save(editor.querySelector("input")?.checked ? t.repeat : t.single, select.value);
    const reset = editor.querySelector("[data-reset]"), forget = editor.querySelector("[data-forget]");
    if (reset) reset.onclick = () => save(t.single, null);
    if (forget) forget.onclick = () => save(t.repeat, null);
  }
  search.oninput = filter.onchange = () => render();
  render();
}
