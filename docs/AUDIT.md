# ARTS KE repository audit — artist interest intake

## Current architecture
- Production branch at audit time: `main`.
- Frontend: single-file static HTML/CSS/JavaScript in `index.html`; no Next.js or Vite build manifest was present in the production branch.
- Hosting: Vercel project `arts-ke`, linked to `Toxyu/arts-ke`.
- Server route: Vercel Node serverless function at `api/artist-interest.js` (added in this change).
- Database: existing Supabase project `gkgleosbmvtwowahupug`.

## Original issue
The "Introduce your work" modal in the production `index.html` used an inline demo submit handler. It displayed a toast and closed the modal without transmitting or persisting any data.

## Changes in this PR
- Replaced the demo handler with a POST to `/api/artist-interest`.
- Added server-side validation for name, email, role and optional portfolio URL.
- Added `public.artist_interests` with RLS enabled. Anonymous clients may insert only the allowed submission columns; service_role is the only role granted SELECT.
- Added a serverless API route that writes through the Supabase REST API using a server-only Supabase secret API key; browser clients never receive privileged credentials.
- Added optional Resend notification support. The Resend secret and a verified sender must be configured before email notifications can be considered live.
- Kept a truthful notice that collector accounts, payments and bidding are separate unfinished services.

## Environment configuration
Configured in Vercel Production and Preview:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key value)
- `ADMIN_NOTIFICATION_EMAIL`

Not configured:
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (must be a verified sender)

The artist-interest API requires `SUPABASE_SECRET_KEY` (or the legacy `SUPABASE_SERVICE_ROLE_KEY` fallback) on the server because public table writes are revoked. Never expose this key through `NEXT_PUBLIC_*`, HTML, client JavaScript, logs, or Git. `DATABASE_URL` is not needed by the Vercel runtime.

## Production entry point
The production domain `artske.vercel.app` currently points to the existing `main` deployment. This PR has a separate Vercel Preview deployment. Production promotion is intentionally pending PR review and the missing email-provider configuration.
