# ARTS KE engineering audit — production intake and live catalogue

## Architecture
- Frontend: static HTML/CSS/JavaScript in `index.html`.
- Hosting and serverless routes: Vercel project `arts-ke`, linked to `Toxyu/arts-ke`.
- Database and private file storage: existing Supabase project `gkgleosbmvtwowahupug`.
- Public requests enter through Vercel API routes. Vercel proxies to Supabase Edge Functions; privileged Supabase credentials remain inside the Supabase Edge Function runtime.
- Edge Functions require JWT verification. Vercel uses the legacy public anon JWT as the bearer token; the browser never receives a service-role key.

## Changes in this PR
- Replaced the non-persistent artist-interest form handler with a real POST to `/api/artist-interest`.
- Artist, collector, auction-interest and gallery enquiries all use the same validated intake pipeline and persist to `public.artist_interests`.
- Added server-side validation, payload size limits, content-type and origin checks, bot-trap field, rate limiting (five per normalized email identity per hour; identity is keyed with the server-only Supabase secret, so callers cannot bypass it by forging forwarded-IP headers), and no-store response headers.
- Locked down the interest table: public roles have no read/write grants; the Edge Function service role manages inserts.
- Added a live approved-artwork catalogue endpoint. The page no longer displays fabricated sample artworks or local-only “saved” actions.
- Catalogue only exposes approved works with verified artist profiles; private artwork images are served through short-lived signed URLs from a private Storage bucket.
- Newsletter form replaced with a real contact route rather than a fake success toast.
- Email notification support is optional and requires Resend secrets to be configured in Supabase Edge Function secrets.

## Environment configuration
Vercel Production and Preview:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` — encrypted legacy anon JWT, required as the Edge Function gateway bearer token with `verify_jwt=true`.
- `NEXT_PUBLIC_SUPABASE_URL` — public project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — browser-safe publishable key.
- `NEXT_PUBLIC_SITE_URL`
- `ADMIN_NOTIFICATION_EMAIL` — notification recipient (the Edge Function reads its own secret, so set it in Supabase too if enabling email).

Supabase Edge Function runtime:
- `SUPABASE_SERVICE_ROLE_KEY` is supplied by the Supabase runtime; it is never configured as a Vercel browser or frontend variable.
- Optional email secrets: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_NOTIFICATION_EMAIL`. Configure with Supabase Edge Function secrets only after verifying the sender domain.
- No direct PostgreSQL `DATABASE_URL` is required for these HTTP/RPC-based functions.

## Current live-data state
- The database currently has zero approved artworks and zero verified artist profiles. The public catalogue therefore correctly renders an empty state instead of inventing artists or artwork.
- Artist interest submissions are persisted to the real Supabase table; a QA-only record is documented in `docs/QA.md`.
- End-to-end live browser submission and physical-device checks remain release verification items. Resend delivery remains inactive until its Supabase Edge Function secrets are configured and the sender domain is verified.

## Release status
- Preview branch: `feature/arts-ke-redesign`.
- Production branch: `main`; it remains on the existing production deployment until PR #2 is reviewed and merged by the repository owner, as required by `AGENTS.md`.
- Collector authentication, artist self-service artwork publishing, payments and timed auctions are not yet shipped. The interface must not imply these workflows are live.
