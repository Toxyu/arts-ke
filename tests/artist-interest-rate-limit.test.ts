import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("artist-interest Edge Function matches the deployed rate-limit RPC signature", () => {
  const functionSource = readFileSync("supabase/functions/artist-interest/index.ts", "utf8");
  const migration = readFileSync("supabase/migrations/20261219064044_rate_limit_artist_interests_by_email_identity.sql", "utf8");
  assert.match(migration, /create function public\\.consume_artist_interest_rate_limit\\(p_identity_hash text\\)/);
  assert.match(functionSource, /consume_artist_interest_rate_limit",\\s*\\{p_identity_hash:identityHash\\}/);
  assert.doesNotMatch(functionSource, /consume_artist_interest_rate_limit",\\s*\\{p_ip_hash:/);
});
