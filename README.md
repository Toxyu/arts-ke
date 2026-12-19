# ARTS KE — full-stack creative marketplace

ARTS KE is a multi-page TypeScript web application served by Vercel and backed by Supabase Auth, PostgreSQL, Row Level Security, private Storage and Edge Functions. HTML files are entry documents and accessible page structure; business logic and interactions run in compiled TypeScript modules and communicate with production APIs.

## Runtime architecture

- Browser: TypeScript modules bundled by Vite.
- Vercel: TypeScript serverless APIs for profile, artist profile, artwork submission, enquiries, catalogue, interest intake and payment readiness.
- Supabase Auth: account sessions, email confirmation and password recovery.
- Supabase PostgreSQL: profiles, roles, artist profiles, artworks, saves and enquiries under RLS.
- Supabase Storage: private artwork uploads under the authenticated user's UUID folder.
- Supabase Edge Functions: approved catalogue and authenticated artwork submission.
- Payments: provider readiness only; checkout remains disabled until real provider onboarding and signed callbacks are implemented.

## Source layout

    index.html, auth.html, account.html, category.html
    studio.html, enquiry.html, auctions.html, admin.html
    src/client/       TypeScript browser application
    src/contracts/    Shared API and domain types
    src/server/       Server-only request and security helpers
    src/styles/       Page styles
    api/              Vercel TypeScript serverless routes
    supabase/
      functions/      Deno TypeScript Edge Functions
      migrations/     PostgreSQL schema, RLS and grants
    tests/            TypeScript API contract tests
    tools/            Python offline catalogue quality tools
    docs/             Architecture and operations

## Production API

- GET /api/health
- GET /api/auth-config — public Supabase URL and publishable/anon key only
- GET/PATCH /api/v1/profile — verified user identity and own profile
- GET/PUT /api/v1/artist-profile — own artist profile; verification is moderator-controlled
- POST /api/v1/artwork-submission — authenticated proxy to Supabase Edge Function
- POST /api/v1/enquiries — verified-user artwork enquiries
- GET/POST /api/v1/auctions — published auctions and manager scheduling
- POST /api/v1/auctions with action=bid — atomic, authenticated bidding
- GET/POST /api/v1/admin — role-protected moderation and auction management
- POST /api/artist-interest — public, rate-limited interest intake
- GET /api/artworks — approved artwork catalogue
- GET /api/payments — provider onboarding status
- POST /api/checkout — intentionally disabled until payment integrations are verified

## Local development

Install dependencies with npm install. Run the API and frontend in separate terminals:

    npm run dev:api
    npm run dev

Vite serves port 5173 and proxies /api requests to Vercel dev on port 3000.

## Quality checks

    npm run typecheck
    npm test
    npm run build
    python -m compileall -q tools tests/test_catalogue_quality.py
    python -m unittest discover -s tests -p 'test_catalogue_quality.py' -v

## Deployment

Vercel runs npm run build and publishes dist. The TypeScript files under api remain serverless functions. Feature-branch pushes create Preview deployments; production follows main. Supabase Edge Functions deploy separately from Vercel.

Never put Supabase secret/service-role keys, database passwords or payment secrets in browser code, NEXT_PUBLIC variables, committed files or logs.
