# Language strategy

The frontend and backend are TypeScript-first. The requested 50% TypeScript allocation is a target to be measured against repository language statistics, not a percentage to fabricate.

- TypeScript: browser modules, shared contracts, Vercel APIs and Supabase Edge Functions.
- SQL: relational schema, RLS, constraints and database procedures.
- Python: offline data quality and future analytics.
- HTML/CSS: semantic multi-page entry documents and styling. They do not contain business logic.

Vite builds HTML entry documents and TypeScript modules into a production application bundle. Vercel runs the TypeScript API routes; Supabase provides persistent database, Auth, Storage and Edge Functions.
