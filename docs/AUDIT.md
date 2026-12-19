# ARTS KE — live engineering audit

Audit date: 2026-12-19

## Runtime architecture

- Frontend: accessible multi-page HTML entry points with TypeScript modules compiled by Vite.
- Hosting and API: Vercel project `arts-ke`, repository `Toxyu/arts-ke`, production domain `https://artske.vercel.app`.
- Identity: Supabase Auth with email confirmation, password login and recovery.
- Data: Supabase PostgreSQL with row-level security and a private `private` schema for guarded authorization helpers.
- Media: private Supabase Storage bucket for original artwork uploads and short-lived signed catalogue URLs.
- Privileged operations: Supabase Edge Functions; service credentials are not placed in browser code or Vercel public variables.

## Implemented application workflows

- Account signup, email confirmation, sign-in, password recovery and sign-out through Supabase Auth.
- Authenticated profile read/update.
- Artist profile creation and owner-scoped editing. Verification remains moderator-controlled.
- Artwork image upload to the private bucket and submission into moderation.
- Collector enquiries persisted to the database for confirmed users.
- Saved artwork records with owner-scoped access.
- Public interest intake for artists, collectors, auction interest and organisations, with server validation, origin checks, a honeypot and server-side rate limiting.
- Public catalogue returns only approved artwork by verified artists; an empty database produces an empty state, not fabricated listings.
- Auction listing, manager scheduling and atomic bid processing through a row-locking database RPC. Public auction reads trigger the JWT-verified `auction-schedule-sync` Edge Function.
- Admin API endpoints are role-protected for moderation and auction management.

## Deliberately gated capabilities

- Checkout is disabled. M-Pesa, cards, PayPal and crypto are provider readiness placeholders until merchant onboarding, signed callbacks, reconciliation and live test transactions are completed.
- Email notifications through Resend remain optional and inactive until the sender domain and Edge Function secrets are configured and tested.
- No production admin account is provisioned by this audit. Do not grant ADMIN by editing user metadata or client-side code.

## Database hardening completed

- Added indexes to 11 previously unindexed foreign-key columns.
- Consolidated overlapping RLS policies without broadening artist ownership, moderator, bidder or public visibility.
- Moved role lookups into `private.current_user_has_role`, a SECURITY DEFINER helper with an empty search path that checks only `auth.uid()`; this avoids granting public access to `user_roles`.
- Restricted `public.sync_auction_statuses()` to `service_role`; the public Vercel API invokes it through the JWT-verified Edge Function instead.
- Internal rate-limit, audit, representation and payment tables remain inaccessible to public roles.

## Verified release evidence

- Main source commit: `ba1e382eebd55ea51855e61772f556facbafdd31`.
- Runtime production deployment: `dc81811f344063e5d1cdf86f9252c8f3c88b6179` (the merged database-hardening PR adds migrations and documentation, not application runtime code).
- GitHub Actions for the hardening PR passed TypeScript type-checking, API contract tests, Vite production build/output verification and Python catalogue quality tests.
- Live homepage, health endpoint and public auction API returned HTTP 200 after the role-helper change.
- Supabase logs confirmed the schedule Edge Function request returned HTTP 200 and its privileged RPC call returned HTTP 204.
- Database privilege checks confirmed anon/authenticated cannot execute the scheduler RPC while service_role can.
- All 11 new foreign-key indexes were confirmed in `pg_indexes`.
- All 15 migration files in `supabase/migrations` now match the production `supabase_migrations.schema_migrations` version/name ledger exactly; there are no missing or extra files.
- The private `artworks` bucket is tracked at 10 MiB with JPEG, PNG, WebP and AVIF support, matching the studio upload validation.
- `artist-interest` Edge Function is active at version 5. Its RPC argument matches the production `p_identity_hash` signature; the rate-limit function was tested for five allowed attempts and rejection of the sixth. The temporary test row was removed.

## Not yet verified end-to-end

The live database currently has no registered user, artist profile, approved artwork or auction records. It has one existing artist-interest record. Therefore this audit does not claim a complete browser-driven signup-to-dashboard, artist-upload-to-moderation, enquiry-persistence, artist-interest submission or real-bid journey. Those require dedicated test accounts and real records, followed by cleanup.

A public HTTP 200 proves the route responds; it does not prove all user workflows. Keep each workflow labelled as not tested until it is exercised with a real account.

## Live advisor notes

- Supabase no-policy findings cover intentionally private internal tables (rate limits, audit events, representation and payment ledgers).
- Remaining SECURITY DEFINER warnings are for the authenticated admin moderation RPC and atomic bid RPC. Their bodies explicitly validate the current caller and required role/email confirmation; they are intentionally callable by authenticated users for those guarded actions.
- Newly created FK indexes may be reported as unused until production records and query volume exist.

## Release discipline

- Preserve the current artwork, editorial imagery and marketplace presentation.
- Merge only after CI passes.
- Vercel Production and Supabase migrations/functions are separate release surfaces. Verify the deployed commit and live API after every runtime release.
- Never describe a placeholder, CI pass, deployed function or HTTP health check as proof of an entire user journey.
