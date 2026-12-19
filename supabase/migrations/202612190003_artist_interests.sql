create table if not exists public.artist_interests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  email text not null check (char_length(email) <= 254),
  role text not null check (role in (
    'Artist / creator',
    'Collector / buyer',
    'Interested in auctions',
    'Gallery / organisation'
  )),
  portfolio_url text,
  created_at timestamptz not null default now()
);

alter table public.artist_interests enable row level security;
revoke all on table public.artist_interests from anon, authenticated;
grant insert (name, email, role, portfolio_url) on public.artist_interests to anon;
grant select on public.artist_interests to service_role;

drop policy if exists "Public can submit artist interest" on public.artist_interests;
create policy "Public can submit artist interest"
  on public.artist_interests
  for insert
  to anon
  with check (
    char_length(btrim(name)) between 2 and 160
    and char_length(email) <= 254
    and position('@' in email) > 1
    and role in (
      'Artist / creator',
      'Collector / buyer',
      'Interested in auctions',
      'Gallery / organisation'
    )
  );

drop policy if exists "Service role can read artist interests" on public.artist_interests;
create policy "Service role can read artist interests"
  on public.artist_interests
  for select
  to service_role
  using (true);
