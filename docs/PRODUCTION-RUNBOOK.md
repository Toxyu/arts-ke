# ARTS KE production runbook

## Runtime topology
- Vercel serverless API routes: `/api/*`; TypeScript handlers are used for new authenticated server endpoints.
- Supabase Auth: user identity and session validation.
- Supabase Postgres: relational data, RLS and transactional integrity.
- Supabase Edge Functions: server-side catalogue reads, authenticated artwork submission and future verified payment callbacks.
- Supabase Storage: private artwork originals; short-lived signed URLs for approved public catalogue media.
- GitHub Actions: TypeScript, Node contract and Python quality gates.

## Health and readiness
- `GET /api/health` is a non-sensitive liveness/readiness check. It returns 200 only when the Supabase Auth health endpoint responds successfully.
- `GET /api/payments` reports provider onboarding status, not transaction capability.
- `POST /api/checkout` remains disabled (503) until provider onboarding, order creation, payment initiation and signed webhook reconciliation are complete.
- Do not expose stack traces, environment variable values, user tokens, database connection strings or payment payloads in health responses.

## Profile API
- `GET /api/v1/profile` and `PATCH /api/v1/profile` require a Supabase access token in the Authorization Bearer header.
- The API validates the token through Supabase Auth, derives the profile ID from the verified user, and forwards the user's own token to PostgREST. Database RLS remains authoritative.
- PATCH accepts only display_name, phone and country_code. It rejects unknown keys and malformed values.
- The publishable/anon key is not an authorization secret. Never use a service-role key for user profile requests.

## Artwork submission\n- Deploy Edge Function `artwork-submission` after reviewing it with the matching Supabase project.\n- The function verifies the caller's Supabase access token, requires an existing artist profile, validates metadata and ownership declaration, checks image paths belong to the caller, and writes through the caller's JWT so RLS remains in force.\n- Upload originals to the private `artworks` bucket under a folder named with the authenticated user UUID. The bucket accepts JPEG, PNG, WebP and AVIF up to 10 MiB.\n- New submissions enter the moderation queue as `SUBMITTED`; they are not published until an authorized moderator approves them.\n- Configure the frontend to call `/functions/v1/artwork-submission` with the user's access token. Do not call this function using a service-role key in the browser.\n\n## Deployment checklist
1. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as Vercel environment variables for Preview and Production.
2. Keep `SUPABASE_SECRET_KEY`, legacy service-role keys, database passwords, payment secrets and webhook tokens server-only; never use a `NEXT_PUBLIC_*` prefix for them.
3. Confirm Supabase Auth Site URL and redirect allowlist include the production domain and intended preview callback URLs.
4. Run CI; resolve every failed check before merge.
5. Verify signup, email confirmation, login, logout, expired session, profile GET/PATCH, cross-account denial, artwork catalogue and enquiry submission on a preview deployment.
6. Apply reviewed SQL migrations using the direct/session migration connection. Do not run migrations automatically in a web request.
7. Promote only the reviewed commit to production; smoke-test health, authentication and catalogue after deployment.
8. Monitor Vercel function errors, Supabase Auth/Postgres logs, storage failures, rate-limit events and webhook processing.

## Incident response
- Authentication failure: inspect Supabase Auth availability, redirect allowlist and token expiry; never ask users to send access tokens.
- Profile access denied: verify owner RLS policies and the authenticated user ID; never weaken RLS to hide an application bug.
- Catalogue unavailable: check Edge Function logs, service role secret presence and artwork/artist join schema. Keep unpublished and unverified works private.
- Suspected credential exposure: rotate the affected credential immediately, revoke the old value, update server-side secret stores, redeploy and review audit logs.
- Payment discrepancy: keep checkout disabled, reconcile provider dashboard against verified webhook events and ledger records; never manually mark an order paid from a browser.

## Release gates still outstanding
- Complete TypeScript migration of legacy JavaScript browser and API logic.
- Add integration tests for profile auth/RLS using isolated test accounts.
- Implement artwork submission and moderation APIs with explicit storage policies.
- Implement transactional order creation and payment provider adapters.
- Configure production secrets and verify production domain redirects.
