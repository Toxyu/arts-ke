# ARTS KE source architecture

ARTS KE remains a multi-page static web application on Vercel with serverless TypeScript APIs and Supabase Edge Functions. Existing public URLs and page-based UX are preserved.

## Source boundaries

- Root HTML files contain semantic page markup and metadata only.
- src/styles contains page stylesheets.
- src/client contains browser-side page controllers.
- api contains Vercel serverless TypeScript entry points.
- api/v1 contains versioned authenticated APIs.
- src/server contains server-only HTTP, origin, and environment helpers. Never import it into browser code.
- src/contracts contains shared client-safe domain types. Never put credentials or privileged authorization decisions here.
- supabase/functions contains independently deployed Deno Edge Functions and is intentionally excluded from the Vercel TypeScript compiler configuration.
- supabase/migrations contains ordered PostgreSQL schema, grants, RLS, and storage changes.
- tests contains TypeScript API contract tests and Python quality tests.
- tools contains offline Python data-quality utilities.
- docs contains architecture, operations, payment, and security documentation.

## Language responsibilities

| Language | Responsibility |
| --- | --- |
| TypeScript | Vercel APIs, shared contracts, server helpers, and progressive browser-module migration |
| JavaScript | Existing browser modules while migrated without changing page behavior |
| SQL | Database schema, constraints, RLS, indexes, and atomic operations |
| Python | Offline catalogue validation, reporting, and future batch analytics |
| HTML/CSS | Accessible page structure and presentation |

The 50/20/15/10/5 mix is a maintained-source target, not a reason to duplicate logic or add artificial code. The repository has not yet reached that measured ratio. New backend business logic must be TypeScript; browser modules are separated from markup and can be migrated page by page.

## Runtime and deployment

- Vercel serves the four root HTML pages, their src/client and src/styles assets, and compiles each api/*.ts handler as a serverless function.
- Supabase Edge Functions remain separately deployed; a Git push to Vercel does not deploy Supabase functions or apply SQL migrations.
- The feature branch creates Vercel preview deployments. Production follows main after merge.
- No frontend framework or bundler is required for the current lightweight multi-page structure.

## Security

- Browser code may use only the Supabase publishable/anon key.
- Secret/service-role keys and database passwords remain in server-side environment configuration.
- Profile writes use the caller's verified JWT and database RLS.
- Catalogue reads expose only approved works belonging to verified artists.
- Checkout remains fail-closed until provider onboarding, signed callbacks, idempotency, and ledger reconciliation are implemented and verified.
