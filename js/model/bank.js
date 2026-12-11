// All amounts here are integer cents. No bank records enter the budget model.
const clean = s => String(s).normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const hints = [
  ["Groceries", /\b(pak.?n.?save|new world|countdown|woolworths|freshchoice|four square)\b/i],
  ["Eating out", /\b(uber eats|ubereats|doordash|mcdonald'?s|kfc|burger king)\b/i],
  ["Transport", /\b(metlink|snapper services|uber trip|uber \*trip|at hop)\b/i],
  ["Subscriptions", /\b(netflix|spotify|disney\+|youtube premium|neon tv)/i],
  ["Utilities", /\b(mercury energy|contact energy|genesis energy|one nz|2degrees)\b/i],
  ["Health", /\b(chemist warehouse|life pharmacy|unichem)\b/i]
];
export const common = [...hints.map(([name]) => name), "Rent", "Insurance", "Fuel", "Shopping", "Entertainment", "Income", "Other", "Transfer"];
export function plansFor(items) {
  return items.filter(s => s.name?.trim() && s.annual > 0)
    .map(s => ({ key: "p:" + s.id, name: s.name.trim(), target: Math.round(s.annual * 3000 / 365) }));
}
async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
export async function prepare(t, user, plan) {
  const label = clean(t.label);
  const merchant = t.merchantId || (label.length >= 3 && label !== "transaction" ? label : "");
  const hash = value => digest(JSON.stringify([user, plan, value]));
  if (!t.transactionId) throw Error("Missing transaction ID");
  return { ...t, single: "t:" + await hash(t.transactionId),
    repeat: merchant ? "m:" + await hash([Math.sign(t.amount), merchant]) : null };
}
export function classify(t, plans, rules) {
  const valid = key => key && (key.startsWith("c:") || plans.some(p => p.key === key));
  const single = rules.get(t.single), repeat = rules.get(t.repeat);
  if (valid(single)) return { key: single, source: "This transaction" };
  if (t.category === "Transfer") return { key: "c:Transfer", source: "Akahu" };
  if (valid(repeat)) return { key: repeat, source: "Your rule" };
  const hint = t.amount < 0 && hints.find(([, re]) => re.test(t.label))?.[0];
  if (t.amount < 0) {
    const exact = plans.filter(p => clean(p.name) === clean(t.label));
    const matches = exact.length ? exact : plans.filter(p => clean(p.name) === clean(hint || t.category));
    if (matches.length === 1 && matches[0].name !== "Uncategorised") return { key: matches[0].key, source: "Auto match" };
  }
  if (hint && t.category === "Uncategorised") return { key: "c:" + hint, source: "Auto match" };
  return { key: "c:" + t.category, source: "Akahu" };
}
export function summary(rows, plans) {
  const lines = plans.map(p => ({ ...p, actual: 0 }));
  let out = 0, unmatched = 0;
  for (const r of rows) {
    if (r.amount >= 0 || r.key === "c:Transfer") continue;
    out -= r.amount;
    const line = lines.find(p => p.key === r.key);
    if (line) line.actual -= r.amount;
    else unmatched -= r.amount;
  }
  return { lines, out, unmatched, target: lines.reduce((n,p) => n + p.target, 0) };
}
