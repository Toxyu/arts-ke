const test = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../api/auth-config");

function response() {
  return {
    headers: {}, code: 200, body: null,
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

function withEnv(values, fn) {
  const previous = {};
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try { return fn(); }
  finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("auth config exposes only public Supabase configuration", () => withEnv({
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_URL: undefined,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test",
  SUPABASE_PUBLISHABLE_KEY: undefined,
  SUPABASE_ANON_KEY: undefined,
  SUPABASE_SERVICE_ROLE_KEY: "must-never-be-exposed"
}, () => {
  const res = response();
  handler({ method: "GET" }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { url: "https://example.supabase.co", anonKey: "sb_publishable_test" });
  assert.equal(JSON.stringify(res.body).includes("must-never-be-exposed"), false);
}));

test("auth config supports the legacy public anon key fallback", () => withEnv({
  NEXT_PUBLIC_SUPABASE_URL: undefined,
  SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
  SUPABASE_PUBLISHABLE_KEY: undefined,
  SUPABASE_ANON_KEY: "legacy-public-anon-key"
}, () => {
  const res = response();
  handler({ method: "GET" }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { url: "https://example.supabase.co", anonKey: "legacy-public-anon-key" });
}));

test("auth config rejects non-GET", () => {
  const res = response();
  handler({ method: "POST" }, res);
  assert.equal(res.code, 405);
  assert.equal(res.headers.Allow, "GET");
});

test("auth config fails closed when public configuration is missing", () => withEnv({
  NEXT_PUBLIC_SUPABASE_URL: undefined,
  SUPABASE_URL: undefined,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
  SUPABASE_PUBLISHABLE_KEY: undefined,
  SUPABASE_ANON_KEY: undefined
}, () => {
  const res = response();
  handler({ method: "GET" }, res);
  assert.equal(res.code, 503);
}));
