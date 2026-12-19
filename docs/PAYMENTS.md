# ARTS KE payment foundation

## Current state
The payment data model and API boundary are scaffolded. **No payment provider is connected and checkout is deliberately disabled.** The status endpoint `GET /api/payments` reports onboarding readiness without exposing credentials. `POST /api/checkout` returns HTTP 503 and never creates an order, contacts a provider, or reports success.

## Planned providers
- M-Pesa Daraja STK Push (KES)
- Visa / Mastercard through a selected card processor
- PayPal Orders
- Crypto through a selected payment processor

Provider labels are planned integration points, not claims of merchant approval or supported live transactions. The server checks for the following environment-variable names only; never place values in source control or the browser:
- M-Pesa: `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_TOKEN`
- Card: `CARD_PROVIDER_SECRET_KEY`, `CARD_PROVIDER_WEBHOOK_SECRET`
- PayPal: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`
- Crypto: `CRYPTO_PROVIDER_API_KEY`, `CRYPTO_PROVIDER_IPN_SECRET`

These names are a neutral adapter contract, not a commitment to a specific card or crypto provider. Add secrets only after merchant registration, directly in the hosting/provider secret manager. Do not send secrets through chat, commits, client-side variables or logs.

## Database foundation
Migration `20261219070000_payment_foundation.sql` creates:
- `orders`: authenticated buyer, artwork reference, immutable title/artist/amount/currency snapshot, idempotency key and lifecycle status.
- `payment_attempts`: provider, provider references, amount/currency snapshot and attempt status.
- `payment_webhook_events`: unique provider event IDs, payload hash, signature-verification flag and processing audit.

All three tables have RLS enabled and deny anon/authenticated table access. Only the Supabase service role can access them. Do not grant browser access to these tables.

## Required implementation before enabling checkout
1. Require Supabase-authenticated buyer identity; never accept buyer ID, artwork price, artist ID or currency as trusted client input.
2. Load an approved, available artwork from the database and calculate the authoritative price server-side.
3. Create an order and payment attempt atomically using the buyer-scoped idempotency key; enforce single-sale inventory/availability with row locking.
4. Implement one server-only adapter per provider. Keep all secrets in server/Edge Function secrets.
5. Verify provider webhook signatures using the raw request body and provider-specific algorithm before processing.
6. Deduplicate webhook event IDs; reconcile amount, currency, order and provider reference; update order to PAID only after verified provider confirmation.
7. Add refunds, cancellation, expiry, reconciliation jobs, audit events, monitoring and rate limits.
8. Test sandbox flows, duplicate/out-of-order callbacks, forged signatures, amount tampering, replay and failure recovery before live enablement.

## Activation gate
A provider is not available merely because environment variables exist. Provider onboarding, callback URLs, webhook signature verification, sandbox tests, production merchant approval and a successful reconciliation test are mandatory. The current API intentionally reports all providers unavailable until a reviewed activation implementation replaces this scaffold.
