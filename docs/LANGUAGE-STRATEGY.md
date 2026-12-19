# Language strategy

The frontend and backend are TypeScript-first. The requested 50% TypeScript allocation is a target to be measured against repository language statistics, not a percentage to fabricate.

- TypeScript: browser modules, shared contracts, Vercel APIs and Supabase Edge Functions.
- SQL: relational schema, RLS, constraints and database procedures.
- Python: offline data quality and future analytics.
- HTML/CSS: semantic multi-page entry documents and styling. They do not contain business logic.

Vite builds HTML entry documents and TypeScript modules into a production application bundle. Vercel runs the TypeScript API routes; Supabase provides persistent database, Auth, Storage and Edge Functions.


## Measured source allocation — 19 Dec 2026

Measured from GitHub blob byte sizes on feature/arts-ke-redesign for TypeScript, JavaScript, Python, SQL, HTML and CSS files (excluding documentation, JSON configuration and generated build output):

| Language | Share |
|---|---:|
| TypeScript | 63.4% |
| HTML | 17.0% |
| CSS | 12.8% |
| SQL | 4.2% |
| Python | 2.6% |
| JavaScript | 0.0% |

This exceeds the requested 50% TypeScript target. The remaining share is split across semantic HTML/CSS, database SQL and focused Python data-quality tooling. Re-measure after significant source changes.
