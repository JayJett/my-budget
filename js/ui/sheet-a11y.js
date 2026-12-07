/* Phase 14B: every sheet is announced by its own title.

   All sheets share one <dialog id="sheet">, whose content is replaced by whichever flow opens it (edit
   sheets, Add asset or debt, Rebalance, Payday plan, the expense picker, History, Settings…). Before 14B
   screen readers called every one of them "Settings". This keeps the dialog's accessible name pointing at
   the heading that is actually showing, whichever code drew it. Nothing else about the sheets changes. */
import { $ } from "./dom.js";

let n = 0;
/** Point the dialog's name at its visible heading (the first h2/h3 in the sheet's own header, else in the sheet). */
export function nameSheet(d = $("#sheet")) {
  if (!d) return;
  const set = d.getAttribute("aria-labelledby"), cur = set && document.getElementById(set);
  if (cur && d.contains(cur) && cur.textContent.trim() && !cur.id.startsWith("sheet-title-")) { d.removeAttribute("aria-label"); return; }
  const h = d.querySelector(".sheet-head h2, .sheet-head h3, [data-sheet-title]") || d.querySelector("h2, h3");
  if (!h || !h.textContent.trim()) { d.removeAttribute("aria-labelledby"); d.setAttribute("aria-label", "Details"); return; }
  if (!h.id) h.id = "sheet-title-" + (++n);
  if (d.getAttribute("aria-labelledby") !== h.id) d.setAttribute("aria-labelledby", h.id);
  d.removeAttribute("aria-label");
}

export function initSheetNames() {
  const d = $("#sheet"); if (!d || typeof MutationObserver !== "function") return;
  new MutationObserver(() => nameSheet(d)).observe(d, { childList: true, subtree: true, characterData: true });
  nameSheet(d);
}
