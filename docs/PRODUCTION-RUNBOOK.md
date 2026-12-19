# ARTS KE production runbook

## Runtime topology

- Vite compiles the TypeScript multi-page frontend to dist.
- Vercel serves built frontend assets and runs api TypeScript files as serverless functions.
- Supabase Auth manages accounts and sessions.
- Supabase Postgres stores profiles, roles, artist profiles, artworks, saves and enquiries under RLS.
- Supabase Storage keeps original artwork images private.
- Supabase Edge Functions serve the approved catalogue and authenticated artwork submission.

## Local development

Run npm run dev:api in one terminal and npm run dev in another. Vite listens on port 5173 and proxies API requests to Vercel dev on port 3000.

## Required Vercel environment

- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY or legacy SUPABASE_ANON_KEY

Never add Supabase secret/service-role keys, database passwords or payment credentials to frontend variables or repository files. Supabase Edge Functions use project-managed runtime secrets.

## User workflows

- Signup, email confirmation, login and password reset use Supabase Auth.
- Profile reads and updates pass through the TypeScript profile API and are scoped to the authenticated user.
- Artist profile upsert is owner-scoped and cannot change its verification status.
- Artwork images upload to the private artworks bucket under the authenticated user's UUID folder.
- Artwork submissions are validated by the Supabase Edge Function and enter the moderation queue. They are not public until approved by an authorised moderator.
- Enquiries require a confirmed account and are persisted under the user's verified identity.
- Saved artwork is stored in artwork_saves with owner-only RLS.
- Auction interest is an interest record only; it does not enable bidding.
- Checkout remains disabled until real provider onboarding, callback verification and reconciliation are complete.

## Release checklist

1. Install dependencies with npm install.
2. Run npm run typecheck, npm test, npm run build and Python quality tests.
3. Confirm Supabase environment variable names are configured in Vercel Preview and Production.
4. Confirm Supabase Auth Site URL and Redirect URL allowlist include production and intended preview URLs.
5. Deploy and verify the artwork-submission Edge Function with JWT verification enabled.
6. Test signup/confirmation/login/reset/logout, profile GET/PATCH, artist profile GET/PUT, private storage upload, artwork submission, catalogue visibility, saved work and enquiry persistence with dedicated test accounts.
7. Verify RLS prevents cross-account reads/writes and users cannot grant themselves ARTIST/ADMIN roles or approve artwork.
8. Merge only after CI and preview smoke tests pass. Vercel auto-deploys main; Supabase Edge Functions and SQL migrations require separate releases.
9. Keep checkout disabled until provider-specific activation gates pass.

## Incident response

- Auth failure: inspect Supabase Auth availability, redirect allowlist and token expiry.
- Profile access denied: inspect caller JWT and owner RLS; do not weaken RLS.
- Artwork upload failure: inspect bucket policies, MIME/size restrictions and user UUID folder.
- Submission failure: inspect Edge Function logs and artist-profile ownership.
- Catalogue unavailable: inspect Edge Function logs, private bucket and approved artist join.
- Suspected credential exposure: rotate affected credentials, revoke old values, update server-side environment and review logs.
