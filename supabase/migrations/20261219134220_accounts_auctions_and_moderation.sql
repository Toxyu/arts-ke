begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres, service_role;

create or replace function private.provision_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 100), '');
  if v_display_name is null or char_length(v_display_name) < 2 then
    v_display_name := left(coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'ARTS KE member'), 100);
  end if;

  insert into public.profiles (id, display_name, country_code)
  values (new.id, v_display_name, 'KE')
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'BUYER'::public.arts_ke_role)
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

revoke all on function private.provision_new_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_arts_ke on auth.users;
create trigger on_auth_user_created_arts_ke
after insert on auth.users
for each row execute function private.provision_new_auth_user();

create or replace function private.assign_artist_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (user_id, role)
  values (new.user_id, 'ARTIST'::public.arts_ke_role)
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

revoke all on function private.assign_artist_role() from public, anon, authenticated;
drop trigger if exists on_artist_profile_created_assign_role on public.artist_profiles;
create trigger on_artist_profile_created_assign_role
after insert on public.artist_profiles
for each row execute function private.assign_artist_role();

create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references public.artworks(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  starting_bid_minor bigint not null check (starting_bid_minor > 0),
  reserve_price_minor bigint check (reserve_price_minor is null or reserve_price_minor >= starting_bid_minor),
  min_increment_minor bigint not null default 100 check (min_increment_minor > 0),
  currency text not null default 'KES' check (currency in ('KES','USD','EUR')),
  highest_bid_minor bigint,
  highest_bidder_user_id uuid references auth.users(id) on delete restrict,
  status text not null default 'SCHEDULED'
    check (status in ('DRAFT','SCHEDULED','LIVE','ENDED','CANCELLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint auctions_valid_window check (ends_at > starts_at),
  constraint auctions_highest_bid_pair check (
    (highest_bid_minor is null and highest_bidder_user_id is null)
    or (highest_bid_minor is not null and highest_bidder_user_id is not null)
  )
);

create index if not exists auctions_public_schedule_idx
  on public.auctions (status, starts_at, ends_at);
create index if not exists auctions_artwork_idx
  on public.auctions (artwork_id);

create table if not exists public.auction_bids (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete restrict,
  bidder_user_id uuid not null references auth.users(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  created_at timestamptz not null default now()
);
create index if not exists auction_bids_auction_created_idx
  on public.auction_bids (auction_id, created_at desc);
create index if not exists auction_bids_bidder_created_idx
  on public.auction_bids (bidder_user_id, created_at desc);

alter table public.auctions enable row level security;
alter table public.auction_bids enable row level security;

grant select on public.auctions to anon, authenticated;
grant insert on public.auctions to authenticated;
grant select on public.auction_bids to authenticated;

drop policy if exists "Public can view published auctions" on public.auctions;
create policy "Public can view published auctions"
on public.auctions for select to anon, authenticated
using (status in ('SCHEDULED','LIVE','ENDED'));

drop policy if exists "Auction managers can view all auctions" on public.auctions;
create policy "Auction managers can view all auctions"
on public.auctions for select to authenticated
using (
  exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
);

drop policy if exists "Auction managers can create auctions" on public.auctions;
create policy "Auction managers can create auctions"
on public.auctions for insert to authenticated
with check (
  created_by = (select auth.uid())
  and status in ('DRAFT','SCHEDULED','LIVE')
  and exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
  and exists (
    select 1 from public.artworks aw
    join public.artist_profiles ap on ap.user_id = aw.artist_user_id
    where aw.id = artwork_id
      and aw.status = 'APPROVED'::public.artwork_status
      and ap.verification_status = 'VERIFIED'
  )
);

drop policy if exists "Bidders can view their own bids" on public.auction_bids;
create policy "Bidders can view their own bids"
on public.auction_bids for select to authenticated
using (bidder_user_id = (select auth.uid()));

drop policy if exists "Auction managers can view all bids" on public.auction_bids;
create policy "Auction managers can view all bids"
on public.auction_bids for select to authenticated
using (
  exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
);

create or replace function public.place_auction_bid(p_auction_id uuid, p_amount_minor bigint)
returns table (bid_id uuid, highest_bid_minor bigint, ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_email_confirmed_at timestamptz;
  v_auction public.auctions%rowtype;
  v_minimum bigint;
  v_bid_id uuid;
  v_new_end timestamptz;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before placing a bid.';
  end if;

  select u.email_confirmed_at into v_email_confirmed_at
  from auth.users u where u.id = v_user_id;
  if v_email_confirmed_at is null then
    raise exception using errcode = '42501', message = 'Confirm your email before bidding.';
  end if;

  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception using errcode = '22023', message = 'Enter a valid bid amount.';
  end if;

  select a.* into v_auction
  from public.auctions a
  where a.id = p_auction_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Auction not found.';
  end if;
  if v_auction.status <> 'LIVE' or v_auction.starts_at > now() or v_auction.ends_at <= now() then
    raise exception using errcode = '55000', message = 'This auction is not currently accepting bids.';
  end if;
  if v_auction.created_by = v_user_id or exists (
    select 1 from public.artworks aw where aw.id = v_auction.artwork_id and aw.artist_user_id = v_user_id
  ) then
    raise exception using errcode = '42501', message = 'You cannot bid on your own artwork or auction.';
  end if;
  if exists (
    select 1 from public.artworks aw
    join public.artist_profiles ap on ap.user_id = aw.artist_user_id
    where aw.id = v_auction.artwork_id
      and (aw.status <> 'APPROVED'::public.artwork_status or ap.verification_status <> 'VERIFIED')
  ) then
    raise exception using errcode = '55000', message = 'This artwork is no longer eligible for auction.';
  end if;

  v_minimum := case
    when v_auction.highest_bid_minor is null then v_auction.starting_bid_minor
    else v_auction.highest_bid_minor + v_auction.min_increment_minor
  end;
  if p_amount_minor < v_minimum then
    raise exception using errcode = '22023', message = 'The minimum next bid is ' || v_minimum::text || ' minor currency units.';
  end if;

  insert into public.auction_bids (auction_id, bidder_user_id, amount_minor)
  values (v_auction.id, v_user_id, p_amount_minor)
  returning id into v_bid_id;

  v_new_end := case
    when v_auction.ends_at - now() <= interval '2 minutes' then v_auction.ends_at + interval '2 minutes'
    else v_auction.ends_at
  end;

  update public.auctions
  set highest_bid_minor = p_amount_minor,
      highest_bidder_user_id = v_user_id,
      ends_at = v_new_end,
      updated_at = now()
  where id = v_auction.id;

  return query select v_bid_id, p_amount_minor, v_new_end;
end;
$$;

revoke all on function public.place_auction_bid(uuid,bigint) from public, anon;
grant execute on function public.place_auction_bid(uuid,bigint) to authenticated;

drop policy if exists "Admins can view all artist profiles" on public.artist_profiles;
create policy "Admins can view all artist profiles"
on public.artist_profiles for select to authenticated
using (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
);

drop policy if exists "Admins can moderate artist profiles" on public.artist_profiles;
create policy "Admins can moderate artist profiles"
on public.artist_profiles for update to authenticated
using (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
)
with check (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
);

drop policy if exists "Admins can view all artworks" on public.artworks;
create policy "Admins can view all artworks"
on public.artworks for select to authenticated
using (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role,'AUCTION_MANAGER'::public.arts_ke_role))
);

drop policy if exists "Admins can moderate artworks" on public.artworks;
create policy "Admins can moderate artworks"
on public.artworks for update to authenticated
using (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
)
with check (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
);

drop policy if exists "Admins can view all enquiries" on public.enquiries;
create policy "Admins can view all enquiries"
on public.enquiries for select to authenticated
using (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
);

drop policy if exists "Admins can update enquiries" on public.enquiries;
create policy "Admins can update enquiries"
on public.enquiries for update to authenticated
using (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
)
with check (
  exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
    and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role))
);

commit;