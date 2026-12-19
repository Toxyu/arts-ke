import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("artist-interest Edge Function matches the deployed rate-limit RPC signature", () => {
  const functionSource = readFileSync("supabase/functions/artist-interest/index.ts", "utf8");
  const migration = readFileSync("supabase/migrations/20261219064044_rate_limit_artist_interests_by_email_identity.sql", "utf8");
  assert.ok(migration.includes("create function public.consume_artist_interest_rate_limit(p_identity_hash text)"));
  assert.ok(functionSource.includes('.rpc("consume_artist_interest_rate_limit",{p_identity_hash:identityHash})'));
  assert.ok(!functionSource.includes("p_ip_hash"));
});
