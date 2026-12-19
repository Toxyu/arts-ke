# ARTS KE QA — artist interest intake

## Automated / database checks
- [x] Supabase migration applied to project `gkgleosbmvtwowahupug`.
- [x] Verified columns: `id`, `name`, `email`, `role`, `portfolio_url`, `created_at`.
- [x] Verified RLS policy: service_role-only management; anon/authenticated have no table privileges.
- [x] Added a clearly labelled QA row and verified the returned row from Supabase SQL.
- [x] Frontend inline JavaScript syntax check passed.
- [x] API route syntax check passed.
- [x] Mocked POST validation/insertion test returned HTTP 200 and invoked the Supabase REST insert path.
- [x] Vercel Preview deployment for `feature/arts-ke-redesign` reached READY.

## Not yet verified
- [ ] Live browser POST from the deployed preview to Supabase after a newly rotated `SUPABASE_SECRET_KEY` is added to Vercel.
- [ ] Resend delivery to the admin inbox. `RESEND_API_KEY` and a verified sender are not configured.
- [ ] Physical phone test (Android/iOS).
- [ ] Production deployment after PR review/merge and server secret configuration.

## QA database record
- Name: `ARTS KE QA Verification`
- Email: `qa-verification@example.com`
- Role: `Artist / creator`
- ID: `6e751401-a0b1-42b9-a384-4a7987696f00`
- This is a QA test record, not a customer submission.
