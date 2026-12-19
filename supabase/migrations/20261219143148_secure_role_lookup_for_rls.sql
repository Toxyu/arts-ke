begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create or replace function private.current_user_has_role(_roles public.arts_ke_role[])
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or _roles is null or cardinality(_roles) = 0 then
    return false;
  end if;

  return exists (
    select 1
    from public.user_roles ur
    where ur.user_id = v_user_id
      and ur.role = any(_roles)
  );
end;
$function$;

revoke all on function private.current_user_has_role(public.arts_ke_role[]) from public;
grant execute on function private.current_user_has_role(public.arts_ke_role[]) to anon, authenticated;

drop policy if exists "artist profile visibility" on public.artist_profiles;
create policy "artist profile visibility" on public.artist_profiles
for select to authenticated
using (
  (select auth.uid()) = user_id
  or private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
);

drop policy if exists "artist profile update" on public.artist_profiles;
create policy "artist profile update" on public.artist_profiles
for update to authenticated
using (
  (select auth.uid()) = user_id
  or private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
)
with check (
  (select auth.uid()) = user_id
  or private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
);

drop policy if exists "artwork visibility for signed in users" on public.artworks;
create policy "artwork visibility for signed in users" on public.artworks
for select to authenticated
using (
  status = 'APPROVED'::public.artwork_status
  or (select auth.uid()) = artist_user_id
  or private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role, 'AUCTION_MANAGER'::public.arts_ke_role])
);

drop policy if exists "artwork update by owner or moderator" on public.artworks;
create policy "artwork update by owner or moderator" on public.artworks
for update to authenticated
using (
  private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
  or (
    (select auth.uid()) = artist_user_id
    and status in ('DRAFT'::public.artwork_status, 'REJECTED'::public.artwork_status)
  )
)
with check (
  private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
  or (
    (select auth.uid()) = artist_user_id
    and status in ('DRAFT'::public.artwork_status, 'SUBMITTED'::public.artwork_status, 'REJECTED'::public.artwork_status)
  )
);

drop policy if exists "bid visibility" on public.auction_bids;
create policy "bid visibility" on public.auction_bids
for select to authenticated
using (
  bidder_user_id = (select auth.uid())
  or private.current_user_has_role(array['AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
);

drop policy if exists "Auction managers can create auctions" on public.auctions;
create policy "Auction managers can create auctions" on public.auctions
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and status in ('DRAFT', 'SCHEDULED', 'LIVE')
  and private.current_user_has_role(array['AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
  and exists (
    select 1
    from public.artworks aw
    join public.artist_profiles ap on ap.user_id = aw.artist_user_id
    where aw.id = artwork_id
      and aw.status = 'APPROVED'::public.artwork_status
      and ap.verification_status = 'VERIFIED'
  )
);

drop policy if exists "published auctions and manager visibility" on public.auctions;
create policy "published auctions and manager visibility" on public.auctions
for select to anon, authenticated
using (
  status in ('SCHEDULED', 'LIVE', 'ENDED')
  or private.current_user_has_role(array['AUCTION_MANAGER'::public.arts_ke_role, 'ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
);

drop policy if exists "Admins can update enquiries" on public.enquiries;
create policy "Admins can update enquiries" on public.enquiries
for update to authenticated
using (private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role]))
with check (private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role]));

drop policy if exists "enquiry visibility" on public.enquiries;
create policy "enquiry visibility" on public.enquiries
for select to authenticated
using (
  sender_user_id = (select auth.uid())
  or private.current_user_has_role(array['ADMIN'::public.arts_ke_role, 'SUPER_ADMIN'::public.arts_ke_role])
);

commit;