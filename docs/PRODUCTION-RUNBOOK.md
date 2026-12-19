# ARTS KE production runbook

## Runtime topology

- Vite compiles the TypeScript multi-page frontend to `dist`.
- Vercel serves built assets and TypeScript serverless API routes.
- Supabase Auth manages accounts and sessions.
- Supabase Postgres stores profiles, roles, artist profiles, artworks, saves, enquiries, auctions and bid/payment foundations under RLS.
- Supabase Storage keeps original artwork images private.
- Supabase Edge Functions serve the approved catalogue, authenticated artwork submission, public artist-interest intake and privileged auction schedule synchronization.

## Environment and secrets

Vercel Production/Preview uses the project URL, browser-safe publishable key, legacy anon JWT for verified Edge Function gateway calls, and public site URL. Never put Supabase secret/service-role keys, database passwords or payment credentials in browser variables, `NEXT_PUBLIC_*` values, repository files or logs.

Supabase Edge Function runtime credentials stay in Supabase-managed secrets. Optional Resend secrets must be configured and sender-domain verified before notifications are enabled.

## User workflows

- Signup, email confirmation, login and password recovery use Supabase Auth.
- Profile reads/updates are scoped to the authenticated user.
- Artist profile writes are owner-scoped; verification is moderator-controlled.
- Artwork images upload under the authenticated user's UUID folder in the private bucket.
- Artwork submissions enter moderation and are not public until approved.
- Catalogue exposes approved artworks from verified artists only.
- Enquiries require a confirmed account and are persisted under the user's identity.
- Saved artwork is owner-scoped.
- Public artist/collector interest is rate-limited and persisted by the server-side intake function.
- Auctions use a privileged Edge Function for schedule synchronization and an atomic, row-locking bid RPC.
- Checkout remains disabled until payment provider onboarding, signed callback validation and reconciliation are complete.

## Database authorization

- Do not grant anon/authenticated SELECT on `user_roles`.
- RLS policies call `private.current_user_has_role`; it checks only `auth.uid()` and has a fixed empty search path.
- `public.sync_auction_statuses()` is executable only by `service_role`. Do not restore anon/authenticated execution; public schedule refreshes must use the JWT-verified `auction-schedule-sync` Edge Function.
- Internal rate-limit, audit and payment tables intentionally have no public policies.
- Admin moderation and auction bidding SECURITY DEFINER RPCs must retain their in-function authorization checks.

## Release checklist

1. Install pinned dependencies with `npm ci`.
2. Run `npm run typecheck`, `npm test`, `npm run build`, Python compile and catalogue quality tests.
3. Confirm required environment variable names are present in Vercel Production and Preview without exposing values.
4. Confirm Supabase Auth Site URL and redirect allowlist include the production domain and intended preview URLs.
5. Verify each Edge Function's deployment version and JWT setting.
6. Test signup/confirmation/login/reset/logout, profile GET/PATCH, artist profile GET/PUT, private storage upload, artwork submission, catalogue visibility, saved work, enquiry persistence, auction scheduling and bidding with dedicated test accounts.
7. Verify cross-account reads/writes are denied and users cannot self-assign privileged roles, verify themselves or approve their own artwork.
8. Confirm the scheduler RPC remains service_role-only and public auction reads work through the Edge Function.
9. Merge after CI and review; verify the exact Vercel deployment commit and live endpoints. SQL migrations and Edge Functions require separate Supabase releases.
10. Keep checkout disabled until provider-specific activation gates pass.

## Known production verification gap

The current database has no real registered users, artist profiles, approved artworks or auctions. HTTP health checks and CI are not substitutes for browser-driven end-to-end tests with dedicated accounts. Record each such workflow as not tested until exercised.

## Incident response

- Auth failure: inspect Supabase Auth availability, redirect allowlist and token expiry.
- Profile access denied: inspect caller JWT and owner RLS; do not weaken policies.
- Artwork upload failure: inspect bucket policies, MIME/size restrictions and user UUID folder.
- Submission failure: inspect Edge Function logs, rate limits and artist-profile ownership.
- Catalogue/auction failure: inspect Edge Function logs, Storage signed URLs, RLS helper privileges and schedule RPC grants.
- Suspected credential exposure: rotate affected credentials, revoke old values, update server-side secrets and review logs.
