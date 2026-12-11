// Personal app only. No service role, database writes or credential logging.
const env = name => Deno.env.get(name);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store"
};
const reply = (data, status = 200) => Response.json(data, { headers, status });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({}, 405);
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({}, 401);
  try {
    const user = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
      headers: { authorization, apikey: env("SUPABASE_ANON_KEY") }, signal: AbortSignal.timeout(8000)
    });
    if (!user.ok) return reply({}, 401);
    const { id } = await user.json();
    const owner = env("AKAHU_OWNER_ID");
    if (!owner) return reply({ setup: true });
    if (!id || owner !== id) return reply({}, 403);
    const token = env("AKAHU_USER_TOKEN"), app = env("AKAHU_APP_ID");
    if (!token || !app) return reply({ setup: true });
    async function read(path) {
      const res = await fetch("https://api.akahu.io/v1/" + path, {
        headers: { Authorization: "Bearer " + token, "X-Akahu-Id": app },
        signal: AbortSignal.timeout(12000), redirect: "error"
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.success || !Array.isArray(data.items)) throw Error();
      return data;
    }
    const accounts = (await read("accounts")).items.filter(a =>
      /^ASB\b/i.test(a.connection?.name || "") && a.status === "ACTIVE" && (a.balance?.currency || a.currency) === "NZD");
    if (!accounts.length) return reply({ empty: true });
    const end = Date.now(), rows = new Map();
    for (const a of accounts) {
      const query = new URLSearchParams({ start: new Date(end - 30 * 86400000).toISOString(), end: new Date(end).toISOString() });
      const seen = new Set();
      while (true) {
        const page = await read("accounts/" + encodeURIComponent(a._id) + "/transactions?" + query);
        for (const t of page.items) {
          if (!t._id || t._account !== a._id || !Number.isFinite(t.amount) || !Number.isFinite(Date.parse(t.date))) throw Error();
          rows.set(t._id, { transactionId: t._id, merchantId: t.merchant?._id || null, date: t.date, amount: Math.round(t.amount * 100), account: a.name,
            label: t.merchant?.name || t.description || "Transaction",
            category: t.type === "TRANSFER" ? "Transfer" :
              t.category?.groups?.personal_finance?.name || t.category?.name || "Uncategorised" });
        }
        const next = page.cursor?.next;
        if (!next) break;
        if (seen.has(next) || seen.size >= 50) throw Error();
        seen.add(next);
        query.set("cursor", next);
      }
    }
    return reply({ rows: [...rows.values()].sort((a,b) => Date.parse(b.date) - Date.parse(a.date)) });
  } catch {
    return reply({ error: "Connection unavailable" }, 502);
  }
});
