# ARTS KE

ARTS KE is a curated digital marketplace for original art, objects, and creative work. It uses a lightweight multi-page frontend, TypeScript serverless APIs on Vercel, and Supabase for authentication, PostgreSQL, storage, and Edge Functions.

## Project layout

~~~text
.
├── index.html                 # Marketplace home
├── category.html              # Live artwork category pages
├── auth.html                  # Sign in, sign up, recovery
├── account.html               # Protected member profile
├── src/
│   ├── client/                 # Browser page controllers
│   ├── styles/                 # Page stylesheets
│   ├── contracts/              # Shared client-safe TypeScript types
│   └── server/                 # Server-only API helpers
├── api/                        # Vercel TypeScript serverless handlers
├── supabase/
│   ├── functions/              # Deno Edge Functions
│   └── migrations/             # PostgreSQL schema and security migrations
├── tests/                      # TypeScript API and Python quality tests
├── tools/                      # Offline Python utilities
└── docs/                       # Architecture and operations documentation
~~~

## API endpoints

- GET /api/health: runtime and Supabase Auth readiness.
- GET /api/auth-config: public Supabase URL and publishable/anon key only.
- GET/PATCH /api/v1/profile: authenticated profile access under owner RLS.
- POST /api/artist-interest: validated interest submission proxy.
- GET /api/artworks: approved public catalogue.
- GET /api/payments: provider onboarding status only.
- POST /api/checkout: intentionally disabled until real payment integrations pass release gates.

## Quality checks

~~~sh
npx --yes --package typescript@5.8.3 tsc --noEmit
npx --yes --package tsx@4.19.2 tsx --test tests/*.test.ts
python -m compileall -q tools tests/test_catalogue_quality.py
python -m unittest discover -s tests -p 'test_catalogue_quality.py' -v
~~~

## Deployment

Pushes to the feature branch create Vercel preview deployments when the project is connected to GitHub. Merging into main triggers production deployment. Supabase Edge Functions and SQL migrations are separate release operations and are not deployed by Vercel.

See docs/ARCHITECTURE.md, docs/PRODUCTION-RUNBOOK.md, and docs/PAYMENTS.md.
