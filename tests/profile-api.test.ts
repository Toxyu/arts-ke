import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/v1/profile";

function response() {
  return {
    headers: {} as Record<string,string>,
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(payload: unknown) { this.body = payload; return this; },
  };
}
function request(method: string, headers: Record<string,string> = {}, body?: unknown) {
  return { method, headers, body };
}

test("profile API requires a bearer token", async () => {
  const res = response();
  await handler(request("GET"), res);
  assert.equal(res.statusCode, 401);
});
test("profile API rejects untrusted browser origins", async () => {
  const res = response();
  await handler(request("GET", { origin: "https://attacker.example" }), res);
  assert.equal(res.statusCode, 403);
});
test("profile PATCH rejects unknown fields before making upstream calls", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => { calls++; throw new Error("unexpected network call"); }) as typeof fetch;
  try {
    const res = response();
    await handler(request("PATCH", { authorization: "Bearer test-token" }, { role: "ADMIN" }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = original;
  }
});
test("profile API validates user first and uses that user's token for RLS", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  const calls: Array<{url:string; init?:RequestInit}> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({url,init});
    if (url.endsWith("/auth/v1/user")) return new Response(JSON.stringify({id:"123e4567-e89b-12d3-a456-426614174000"}), {status:200});
    return new Response(JSON.stringify([{id:"123e4567-e89b-12d3-a456-426614174000",display_name:"Test Artist"}]), {status:200});
  }) as typeof fetch;
  try {
    const res = response();
    await handler(request("GET", { authorization: "Bearer user-access-token" }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(calls.length, 2);
    assert.equal(new Headers(calls[1].init?.headers).get("authorization"), "Bearer user-access-token");
    assert.equal(new Headers(calls[1].init?.headers).get("apikey"), "sb_publishable_test");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = originalKey;
  }
});
