# ARTS KE application architecture

## Application model

ARTS KE is a full-stack web application, not a static brochure. Root HTML documents are Vite multi-page entry points. Interactive page behavior is implemented in TypeScript modules under src/client, bundled by Vite into production assets. The application communicates with server-side TypeScript APIs and Supabase over HTTPS.

## Request flows

1. Authentication: browser TypeScript -> /api/auth-config -> Supabase Auth. Sessions persist in the Supabase client.
2. Profile: browser -> /api/v1/profile -> Supabase Auth user endpoint -> PostgREST with caller JWT -> owner RLS.
3. Artist profile: browser -> /api/v1/artist-profile -> verified Auth identity -> PostgREST upsert with caller JWT -> owner RLS. Verification status is never accepted from browser input.
4. Artwork upload: browser -> private Supabase Storage with authenticated user JWT and owner-folder RLS -> /api/v1/artwork-submission -> Supabase Edge Function -> authenticated database writes. New work remains private until moderator approval.
5. Catalogue: browser -> /api/artworks -> active Supabase catalogue Edge Function -> approved artworks and short-lived signed image URLs.
6. Enquiries: browser -> /api/v1/enquiries -> verified Auth identity -> PostgREST with caller JWT -> enquiry RLS.
7. Saved works: browser -> Supabase Data API with publishable key and user JWT -> owner-only RLS.
8. Payments: provider readiness is informational only. Checkout remains disabled until provider adapters, merchant credentials, signed callback verification, idempotency and reconciliation are implemented.

## Languages and responsibilities

- TypeScript: browser application, shared contracts, Vercel APIs and Supabase Edge Functions.
- SQL: schema, constraints, RLS, grants and atomic database logic.
- Python: offline data-quality tools and future analytics.
- HTML/CSS: accessible page structure and presentation; no business logic.

The requested 50% TypeScript allocation is a source-allocation objective. The exact percentage must be measured from repository language statistics rather than claimed without measurement.

## Security boundaries

- Publishable/anon key is public and always paired with RLS.
- Secret/service-role keys remain only in trusted server environments.
- API routes validate methods, origin, request shapes and bearer tokens.
- User-owned writes forward the verified caller JWT to PostgREST so RLS remains authoritative.
- Artist verification, role grants, artwork approval and payment success cannot be set by user-editable metadata or browser input.
- Private image objects use owner UUID folders and signed URLs for approved public works.


## Accounts, moderation and auctions

- A private-schema Auth trigger provisions each new account with a profile and BUYER role; a second trigger adds ARTIST when an artist profile is created. User-editable metadata never grants privileges.
- Admin-only RLS policies protect artist verification, artwork approval and enquiry management.
- Timed auctions are stored in PostgreSQL. `place_auction_bid` locks the auction row and enforces confirmed email, open window, minimum increment and no self-bidding in one transaction. Late bids extend closing by two minutes.
- The public auction UI refreshes from the database. Bidding records bids only; it does not take payment or guarantee settlement. Checkout remains disabled until a real provider is onboarded and verified.


## Privilege boundaries
Artist profile owner writes are limited by PostgreSQL column grants to the artist name, biography, disciplines and portfolio URL. The verification status column is not writable by normal authenticated clients; the dedicated `moderate_artist_profile` function checks ADMIN/SUPER_ADMIN from `user_roles` before changing it. Anonymous direct inserts into `enquiries` are revoked; the public artist-interest form uses its separate rate-limited Edge Function.
