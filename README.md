# ARTS KE

ARTS KE is a curated digital marketplace for Kenyan and African visual art. This repository contains the web experience, serverless APIs, Supabase Edge Functions, database migrations, and automated quality checks.

## Runtime architecture

- `api/`: Vercel serverless endpoints. New authenticated backend endpoints are written in TypeScript.
- `src/contracts/`: shared domain contracts.
- `src/server/`: server-only HTTP and authentication helpers.
- `supabase/functions/`: Supabase Edge Functions for server-side workflows.
- `supabase/migrations/`: reviewed PostgreSQL schema, RLS, storage and payment foundation changes.
- `tools/`: offline Python data quality utilities.
- `tests/`: API contract tests and Python unit tests.

## Important endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Non-sensitive runtime and Supabase Auth readiness |
| `GET /api/v1/profile` | Read the authenticated member's profile |
| `PATCH /api/v1/profile` | Update allowlisted profile fields under owner RLS |
| `GET /api/artworks` | Read the approved public artwork catalogue |
| `GET /api/payments` | Report provider onboarding status only |
| `POST /api/checkout` | Deliberately disabled until payment providers and webhook reconciliation are production-ready |

Supabase Edge Functions:
- `artwork-catalogue`: approved public catalogue with short-lived signed artwork image URLs.
- `artwork-submission`: authenticated artist artwork submission into moderation.

## Local quality checks

Requirements: Node.js 22, TypeScript 5.8.3, Python 3.12. Deno is required to locally type-check Edge Functions.

```sh
node --test tests/*.test.js
npx --yes --package typescript@5.8.3 tsc --noEmit
npx --yes --package tsx@4.19.2 tsx --test tests/profile-api.test.ts
python -m unittest discover -s tests -p 'test_catalogue_quality.py' -v
python -m compileall -q tools
```

## Environment configuration

Use `.env.example` as a variable-name reference. Store actual values only in the Vercel/Supabase secret managers. Never commit a database password, Supabase secret/service-role key, payment provider credential, webhook secret, or user access token. Browser code may use only the Supabase publishable/legacy anon key.

## Deployment

1. Review the migration and Edge Function changes.
2. Configure Preview and Production environment variables.
3. Deploy Supabase Edge Functions and apply reviewed migrations using the approved migration workflow.
4. Run all CI checks and test signup, email confirmation, login, profile ownership, artwork upload/submission and moderation on Preview.
5. Keep checkout disabled until provider merchant onboarding, signed webhook verification, idempotency, ledger reconciliation and refund paths pass review.
6. Promote the exact reviewed commit to Production and run the smoke tests in `docs/PRODUCTION-RUNBOOK.md`.

See:
- `docs/PRODUCTION-RUNBOOK.md`
- `docs/LANGUAGE-STRATEGY.md`
- `docs/PAYMENTS.md`
- `docs/AUDIT.md`
- `docs/QA.md`
