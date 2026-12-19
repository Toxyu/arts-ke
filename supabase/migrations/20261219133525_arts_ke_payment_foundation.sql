-- ARTS KE payment foundation.
-- This migration creates auditable order/payment records only. No provider is enabled
-- and no order can be marked PAID without a future verified server-side webhook.
begin;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_user_id uuid not null references auth.users(id) on delete restrict,
  artwork_id uuid not null references public.artworks(id) on delete restrict,
  idempotency_key text not null,
  currency text not null check (currency in ('KES','USD','EUR')),
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'PENDING_PAYMENT'
    check (status in ('PENDING_PAYMENT','PAYMENT_PROCESSING','PAID','PAYMENT_FAILED','CANCELLED','REFUNDED','EXPIRED')),
  artwork_title_snapshot text not null,
  artist_user_id_snapshot uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (buyer_user_id, idempotency_key)
);

create index if not exists orders_buyer_created_idx
  on public.orders (buyer_user_id, created_at desc);
create index if not exists orders_artwork_status_idx
  on public.orders (artwork_id, status);

create table if not exists public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  provider text not null check (provider in ('MPESA','CARD','PAYPAL','CRYPTO')),
  provider_reference text,
  provider_checkout_reference text,
  status text not null default 'CREATED'
    check (status in ('CREATED','PENDING','SUCCEEDED','FAILED','CANCELLED','EXPIRED','REFUNDED')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency in ('KES','USD','EUR')),
  failure_code text,
  failure_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_attempts_order_created_idx
  on public.payment_attempts (order_id, created_at desc);
create unique index if not exists payment_attempts_provider_reference_uq
  on public.payment_attempts (provider, provider_reference)
  where provider_reference is not null;

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('MPESA','CARD','PAYPAL','CRYPTO')),
  provider_event_id text not null,
  event_type text not null,
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  signature_verified boolean not null default false,
  processed_at timestamptz,
  processing_error text,
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

alter table public.orders enable row level security;
alter table public.payment_attempts enable row level security;
alter table public.payment_webhook_events enable row level security;

revoke all on public.orders, public.payment_attempts, public.payment_webhook_events from anon, authenticated;
grant all on public.orders, public.payment_attempts, public.payment_webhook_events to service_role;

commit;
