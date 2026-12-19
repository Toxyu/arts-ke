# ARTS KE QA — artist interest intake

## Verified implementation
- [x] Supabase artist-interest table exists with RLS enabled.
- [x] Only service_role can manage artist-interest records; anon and authenticated have no table privileges.
- [x] Database-backed rate-limit RPC is installed and callable by service_role only.
- [x] Supabase Edge Function `artist-interest` deployed and ACTIVE with JWT verification enabled.
- [x] Vercel API route is a server-to-server proxy; it does not contain or expose the Supabase secret key.
- [x] Browser form submits to `POST /api/artist-interest`, with loading, duplicate-submit protection, validation and status messaging.

## Not yet verified / release blockers
- [ ] Live browser submission through the deployed Vercel preview and Supabase Edge Function.
- [ ] Verify a new row from a real test submission and confirm rate limiting returns HTTP 429 after the allowed threshold.
- [ ] Resend delivery: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `ADMIN_NOTIFICATION_EMAIL` must be configured as Supabase Edge Function secrets before email can be considered live.
- [ ] Test the preview on a physical Android and iOS device.
- [ ] Review and merge PR #2 according to repository owner policy, then verify production deployment.
- [ ] Full artist profiles, artwork publishing, collector authentication, payments and live auctions are separate product work and are not represented as implemented.

## QA database record
A prior QA-only record exists:
- Name: `ARTS KE QA Verification`
- Email: `qa-verification@example.com`
- Role: `Artist / creator`
- ID: `6e751401-a0b1-42b9-a384-4a7987696f00`
- This is a QA test record, not a customer submission.
