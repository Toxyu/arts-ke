# ARTS KE QA — artist intake and catalogue

## Verified implementation
- [x] Supabase `artist_interests` table exists with RLS enabled.
- [x] Public `anon` and `authenticated` roles have no table privileges; the service role manages the intake table.
- [x] Database-backed rate-limit RPC is installed, callable only by service_role, and keys its hourly quota to a server-keyed hash of normalized email (not caller-controlled IP headers).
- [x] Supabase Edge Functions `artist-interest` and `artwork-catalogue` are ACTIVE with JWT verification enabled.
- [x] Vercel proxy uses an encrypted legacy anon JWT as the gateway bearer token; no privileged key is in Vercel frontend variables.
- [x] Vercel preview deployment for commit `84143ec4d5f0d5c37a43d3d2e2bee3c36c5e5bcd` reached READY.
- [x] Inline browser JavaScript syntax check passed.
- [x] Hard-coded sample artwork cards and the local-only “Saved to your collection (Demo only)” toast were removed.
- [x] Discovery now fetches `GET /api/artworks`; only approved artwork attached to a verified artist profile is eligible to appear.
- [x] Artist, collector, auction-interest and gallery forms submit to `POST /api/artist-interest` with loading, duplicate-submit protection, validation and status messaging.
- [x] Storage bucket `artworks` is private with a 10 MB limit and image MIME allowlist.

## Live data
- [x] Current approved artwork count: 0.
- [x] Current verified artist profile count: 0.
- The collection should therefore show the honest empty state until actual artist records and approved listings are onboarded.

## Automated checks completed
- [x] Six Node.js tests pass for method enforcement, origin rejection, content-type rejection, oversized payload rejection, successful proxy forwarding, and backend error propagation.
- [x] Database rate-limit test allows attempts 1–5 and rejects attempt 6; temporary test counter was removed afterward.
- [x] Rate-limit storage uses a keyed hash of normalized email rather than a caller-controlled forwarded-IP header.

## Release checks still outstanding
- [ ] Complete an actual browser POST from the deployed preview and verify its HTTP response and a newly inserted Supabase row. Automated external HTTP testing was not available during this engineering pass.
- [ ] Exercise the five-per-hour email-identity rate limit from a real client and verify HTTP 429.
- [ ] Configure Resend secrets in Supabase Edge Function settings and verify inbox delivery. Email is not live until this is done.
- [ ] Test on physical Android and iOS devices.
- [ ] Owner review and merge PR #2, then verify the production deployment and domain.
- [ ] Artist registration, artist self-service artwork upload, collector accounts, checkout/payments and live auctions remain separate product features, not completed functionality.

## QA database record
A prior QA-only record exists:
- Name: `ARTS KE QA Verification`
- Email: `qa-verification@example.com`
- Role: `Artist / creator`
- ID: `6e751401-a0b1-42b9-a384-4a7987696f00`
- This is a QA test record, not a customer submission.


## Accounts, moderation and auctions — 19 Dec 2026
- [x] Signup trigger creates `profiles` and BUYER role atomically.
- [x] Artist profile trigger adds ARTIST role without permitting browser role escalation.
- [x] Auctions and bids tables have RLS enabled; public users see only published auctions and bidders see only their own bid records.
- [x] Atomic `place_auction_bid` RPC locks the auction row, checks email confirmation, auction window, minimum increment and self-bidding restrictions.
- [x] Admin-only policies and API routes protect artist verification, artwork moderation and enquiry queues.
- [ ] Real signup/email confirmation/profile save and live bid require an authorised test account; production database currently has zero user accounts and zero approved artworks.
- [ ] First administrator must be explicitly promoted after the intended admin signs up; no admin account was fabricated or silently elevated.
- [ ] Payment checkout remains disabled until Daraja merchant credentials, callback setup and successful sandbox/production reconciliation are supplied and verified.


## Privilege hardening — 19 Dec 2026
- [x] Verified that authenticated users cannot INSERT or UPDATE `artist_profiles.verification_status` at the PostgreSQL column-privilege layer.
- [x] Artist verification is performed only by `moderate_artist_profile`, which checks the caller's ADMIN/SUPER_ADMIN role.
- [x] Anonymous users cannot insert directly into `enquiries`; the public artist-interest intake remains a separate rate-limited service-role path.
- [ ] Browser signup and full profile save still require a real, email-confirmed test account; production currently has no registered members.


## Auction lifecycle verification — 19 Dec 2026
- [x] Scheduled auctions automatically become LIVE when their start time is reached.
- [x] Expired auctions automatically become ENDED when the public auction listing refreshes.
- [x] PostgreSQL partial unique index prevents one artwork being scheduled in multiple active auctions.
- [x] Database lifecycle tests exercised scheduled → live → ended transitions and removed all temporary QA records.
- [x] Database security test confirmed a normal authenticated user cannot change artist verification status.
