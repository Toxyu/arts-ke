begin;

drop policy if exists "Admins can view all artist profiles" on public.artist_profiles;
drop policy if exists "artist owner read" on public.artist_profiles;
create policy "artist profile visibility" on public.artist_profiles
for select to authenticated
using (
  (select auth.uid()) = user_id
  or exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
);

drop policy if exists "Admins can moderate artist profiles" on public.artist_profiles;
drop policy if exists "artist owner update" on public.artist_profiles;
create policy "artist profile update" on public.artist_profiles
for update to authenticated
using (
  (select auth.uid()) = user_id
  or exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
)
with check (
  (select auth.uid()) = user_id
  or exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
);

drop policy if exists "Admins can view all artworks" on public.artworks;
drop policy if exists "artwork visibility for signed in users" on public.artworks;
create policy "artwork visibility for signed in users" on public.artworks
for select to authenticated
using (
  status = 'APPROVED'::public.artwork_status
  or (select auth.uid()) = artist_user_id
  or exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role, 'AUCTION_MANAGER'::public.arts_ke_role)
  )
);

drop policy if exists "Admins can moderate artworks" on public.artworks;
drop policy if exists "artist edits own submission" on public.artworks;
create policy "artwork update by owner or moderator" on public.artworks
for update to authenticated
using (
  exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
  or (
    (select auth.uid()) = artist_user_id
    and status in ('DRAFT'::public.artwork_status, 'REJECTED'::public.artwork_status)
  )
)
with check (
  exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
  or (
    (select auth.uid()) = artist_user_id
    and status in ('DRAFT'::public.artwork_status, 'SUBMITTED'::public.artwork_status, 'REJECTED'::public.artwork_status)
  )
);

drop policy if exists "Auction managers can view all bids" on public.auction_bids;
drop policy if exists "Bidders can view their own bids" on public.auction_bids;
create policy "bid visibility" on public.auction_bids
for select to authenticated
using (
  bidder_user_id = (select auth.uid())
  or exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
);

drop policy if exists "Auction managers can view all auctions" on public.auctions;
drop policy if exists "Public can view published auctions" on public.auctions;
create policy "published auctions and manager visibility" on public.auctions
for select to anon, authenticated
using (
  status in ('SCHEDULED', 'LIVE', 'ENDED')
  or (
    (select auth.uid()) is not null
    and exists (
      select 1 from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role in ('AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
    )
  )
);

drop policy if exists "Admins can view all enquiries" on public.enquiries;
drop policy if exists "own enquiry read" on public.enquiries;
create policy "enquiry visibility" on public.enquiries
for select to authenticated
using (
  sender_user_id = (select auth.uid())
  or exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role)
  )
);

commit;