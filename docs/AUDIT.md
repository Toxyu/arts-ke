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
- Added a serverless API route that writes through the Supabase REST API using the publishable/anon key and relies on the table's narrow INSERT grant and RLS policy.
- Added optional Resend notification support. The Resend secret and a verified sender must be configured before email notifications can be considered live.
- Kept a truthful notice that collector accounts, payments and bidding are separate unfinished services.

## Environment configuration
Configured in Vercel Production and Preview:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `ADMIN_NOTIFICATION_EMAIL`

Not configured:
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (must be a verified sender)

The artist-interest API does not require `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL`: it performs only a constrained anonymous INSERT under RLS. A service-role key must not be added to client code.

## Production entry point
The production domain `artske.vercel.app` currently points to the existing `main` deployment. This PR has a separate Vercel Preview deployment. Production promotion is intentionally pending PR review and the missing email-provider configuration.
