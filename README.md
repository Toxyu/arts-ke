# ARTS KE

A curated marketplace concept for original art and creative work, with artist representation, collector enquiries and future timed auctions.

## Preview pages
Home, marketplace, artwork detail, artists, auctions, sell, contact, help, account, sign in, dashboard preview, about, terms and privacy.

Catalogue and artist cards are illustrative sample content. Forms, authentication, uploads, payments and bidding are not live until the dedicated backend is configured.

## Planned stack
Supabase Auth, PostgreSQL with RLS, private Storage, Vercel and GitHub. Never expose a Supabase service-role key in browser code. Do not allow clients to assign roles. Artist representation requires explicit authorization. Auction and payment operations must be server-authoritative and reconciled.

## Database
The initial schema is in supabase/migrations/202612190001_arts_ke_core.sql. Review and test it in a dedicated ARTS KE Supabase project before production use.
