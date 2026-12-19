# ARTS KE language allocation and engineering standard

## Target allocation

The engineering target is measured by maintained, first-party executable source lines (excluding generated files, dependencies, lockfiles, fixtures, and vendored code). It is an architectural target, not a reason to add filler code.

| Language | Target share | Responsibility |
|---|---:|---|
| TypeScript | 50% | Primary application, API contracts, auth/profile flows, artwork catalogue, auction state machine, payment orchestration, typed integrations |
| Python | 20% | Offline catalogue/data quality, reporting, analytics, recommendation experiments and batch jobs |
| SQL | 15% | PostgreSQL schema, constraints, RLS, indexes, transactional functions and migrations |
| JavaScript | 10% | Small browser compatibility scripts and legacy integrations pending TypeScript migration |
| HTML/CSS | 5% | Semantic page structure and presentation |

The percentages are a target mix for maintained executable code, not a claim about the current repository or GitHub's byte-based language chart. Do not inflate the percentages with generated declarations, duplicate implementations, vendored code or comments.

## Boundaries

- TypeScript is the default for all new application and server-side business logic. Use strict types at API boundaries and validate untrusted runtime input; TypeScript types alone do not validate HTTP payloads.
- Python is for data-intensive/offline work and separately deployed jobs or services with an explicit operational owner. Do not introduce a Python microservice just to meet a percentage.
- SQL owns relational integrity, least-privilege grants, RLS and atomic database operations. Never replace database authorization with UI checks.
- JavaScript is limited to existing static-page code while those pages are incrementally migrated. Do not create parallel TypeScript and JavaScript implementations of the same business rule.
- HTML/CSS remains presentation-only. Never embed secrets or privileged authorization decisions in the browser.

## Migration sequence

1. Establish typed shared domain contracts in `src/contracts/marketplace.ts`.
2. Migrate Vercel API handlers and browser modules to TypeScript in small, independently testable changes.
3. Keep Supabase Edge Functions in TypeScript and share compatible contracts without importing browser-only code.
4. Use Python quality tooling for catalogue exports and later analytics/batch processing; keep it offline until a separately reviewed production execution path exists.
5. Preserve SQL migrations as the source of truth for database changes and test RLS/privilege behavior.
6. Track actual source-line allocation at each release; accept temporary deviations where a safe migration would otherwise require a risky rewrite.

## Current implementation added

- `src/contracts/marketplace.ts`: shared types for member profiles, artwork summaries, interest submissions and API results.
- `tools/catalogue_quality.py`: offline checks for required catalogue fields, duplicate IDs, approval state, price values and HTTPS image URLs.
- `tests/test_catalogue_quality.py`: Python unit tests for the catalogue quality checks.
- GitHub Actions runs Python compilation and unit tests alongside existing Node API contract tests.

## Release safety

The Python quality tool consumes a redacted JSON export only. It does not connect to production, hold credentials, publish artworks or change database records. New Python runtime services require a separate deployment, observability, authentication, data-access and rollback review.


## Source-layout migration update

- Extracted inline styles into src/styles/home.css, category.css, account.css, and auth.css.
- Extracted page controllers into src/client/home.js, category.js, account.js, and auth.js while preserving the existing HTML routes and page interactions.
- Migrated the Vercel API endpoints for artist-interest, artwork catalogue, auth configuration, checkout, and payment readiness from JavaScript to typed TypeScript handlers.
- Moved their API contract tests to TypeScript test files and retained the independent Python quality test suite.
- Shared server-only request, origin, security-header, and Supabase configuration helpers live in src/server/http.ts.
- The browser modules remain JavaScript during this safe extraction step. Their migration to TypeScript is a separate incremental change; the 50/20/15/10/5 source allocation remains a target, not a measured current state.
