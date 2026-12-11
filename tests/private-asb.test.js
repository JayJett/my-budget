import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../supabase/functions/private-asb/index.js", import.meta.url), "utf8");

test("Only the exact verified owner may reach Akahu, regardless of household or request body", async () => {
  let handler, calls = 0, id = "other";
  const env = { AKAHU_OWNER_ID: "owner", AKAHU_APP_ID: "demo", AKAHU_USER_TOKEN: "demo" };
  runInNewContext(source, {
    Deno: { serve: fn => { handler = fn; }, env: { get: k => env[k] } },
    Response, AbortSignal, URLSearchParams,
    fetch: async url => {
      if (url.endsWith("/auth/v1/user")) return Response.json({ id, user_metadata: { id: "owner" } });
      calls++;
      return Response.json({ success: true, items: [] });
    }
  });
  const request = () => new Request("https://example.com", { method: "POST",
    headers: { authorization: "Bearer test" }, body: JSON.stringify({ id: "owner" }) });
  assert.equal((await handler(new Request("https://example.com", { method: "POST" }))).status, 401);
  const denied = await handler(request());
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), {});
  assert.equal(calls, 0);
  id = "owner";
  assert.deepEqual(await (await handler(request())).json(), { empty: true });
  id = "other";
  assert.equal((await handler(request())).status, 403);
  delete env.AKAHU_OWNER_ID;
  assert.deepEqual(await (await handler(request())).json(), { setup: true });
  assert.equal(calls, 1);
});
