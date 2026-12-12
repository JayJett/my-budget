// All identity comes from Supabase Auth. Never accept a user ID, token or URL from the caller.
const env = name => Deno.env.get(name);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store"
};
const reply = (data, status = 200) => Response.json(data, { headers, status });


const callback = "https://jayjett.github.io/my-budget/bank-return.html";
const api = "https://api.akahu.io/v1/";
const request = (url, init) => fetch(url, { ...init, redirect:"error", signal:AbortSignal.timeout(12000) });
async function link(member_id, task, payload = null, provider_id = null) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await request(env("SUPABASE_URL") + "/rest/v1/rpc/moni_bank_link", {
    method:"POST", headers:{ apikey:key, Authorization:"Bearer " + key, "Content-Type":"application/json" },
    body: JSON.stringify({ member_id, task, payload, provider_id })
  });
  if (!r.ok) throw Error();
  return r.json();
}
const authHeaders = (app,token) => ({ Authorization:"Bearer " + token, "X-Akahu-Id":app });
async function revoke(app, token) {
  const r = await request(api+"token",{method:"DELETE",headers:authHeaders(app,token)});
  if (r.status !== 401 && !r.ok) throw Error();
}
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

    if (!id) return reply({},401);
    const { action, state, code } = await req.json();
    const personal = env("AKAHU_OWNER_ID") === id;
    const app = personal ? env("AKAHU_APP_ID") : env("MONI_AKAHU_CLIENT_ID");
    const secret = env("MONI_AKAHU_CLIENT_SECRET");
    const ready = !!(app && secret && !personal && app !== env("AKAHU_APP_ID"));
    if (action === "start" && ready) {
      const nonce = crypto.randomUUID() + crypto.randomUUID();
      if (await link(id,"start",nonce) !== "ok") return reply({error:"Already linked"},409);
      const params = new URLSearchParams({ response_type:"code", client_id:app, redirect_uri:callback,
        state:nonce, scope:"ENDURING_CONSENT ACCOUNTS TRANSACTIONS" });
      return reply({ url:"https://oauth.akahu.nz/?" + params, state:nonce });
    }
    if (action === "finish" && ready) {
      if (typeof state !== "string" || !state || typeof code !== "string" || !code || await link(id,"consume",state)!=="ok") return reply({},400);
      const r = await request(api+"token",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({grant_type:"authorization_code",code,redirect_uri:callback,client_id:app,client_secret:secret})});
      const data = await r.json();
      if (!r.ok || !data.success || !data.access_token) return reply({},400);
      try {
        const me = await request(api+"me",{headers:authHeaders(app,data.access_token)});
        const who = (await me.json()).item?._id;
        if (!me.ok || !who || await link(id,"save",data.access_token,who)!=="ok") throw Error();
      } catch {
        await revoke(app,data.access_token);
        throw Error();
      }
      return reply({connected:true});
    }
    const token = personal ? env("AKAHU_USER_TOKEN") : ready ? await link(id,"read") : null;
    if (action === "status" || !token || !app) return reply({version:2,personal,ready,connected:!!(token && app)});
    if (action === "disconnect" && !personal) {
      await revoke(app,token);
      await link(id,"clear");
      return reply({connected:false});
    }
    if (action !== "feed") return reply({},400);
    async function read(path) {
      const res = await request(api+path,{headers:authHeaders(app,token)});
      if (res.status === 401 && !personal) { await link(id,"clear"); throw Error(); }
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.success || !Array.isArray(data.items)) throw Error();
      return data;
    }
    const accounts = (await read("accounts")).items.filter(a =>
      (!personal || /^ASB\b/i.test(a.connection?.name || "")) && a.status === "ACTIVE" && (a.balance?.currency || a.currency) === "NZD");
    if (!accounts.length) return reply({ rows: [], accounts: [] });
    const end = Date.now(), rows = new Map();
    for (const a of accounts) {
      const query = new URLSearchParams({ start: new Date(end - 90 * 86400000).toISOString(), end: new Date(end).toISOString() });
      const seen = new Set();
      while (true) {
        const page = await read("accounts/" + encodeURIComponent(a._id) + "/transactions?" + query);
        for (const t of page.items) {
          if (!t._id || t._account !== a._id || !Number.isFinite(t.amount) || !Number.isFinite(Date.parse(t.date))) throw Error();
          rows.set(t._id, { transactionId: t._id, merchantId: t.merchant?._id || null, date: t.date, amount: Math.round(t.amount * 100), account: a.name, accountId:a._id,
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
    return reply({ accounts:accounts.map(a=>({id:a._id,name:a.name,bank:a.connection?.name,updated:a.refreshed?.transactions || null})), rows: [...rows.values()].sort((a,b) => Date.parse(b.date) - Date.parse(a.date)) });
  } catch {
    return reply({ error: "Connection unavailable" }, 502);
  }
});
