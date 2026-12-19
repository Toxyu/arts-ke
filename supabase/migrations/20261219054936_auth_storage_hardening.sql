create schema if not exists private;

create or replace function private.handle_arts_ke_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data->>'display_name'),100),''), 'ARTS KE member')
  )
  on conflict (id) do nothing;

  insert into public.user_roles(user_id, role)
  values (new.id, 'BUYER')
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_arts_ke_new_user() from public, anon, authenticated;

drop trigger if exists on_arts_ke_user_created on auth.users;
create trigger on_arts_ke_user_created
after insert on auth.users
for each row execute function private.handle_arts_ke_new_user();

-- Keep moderation fields server-controlled. Users may edit only descriptive artist fields.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, phone, country_code, avatar_path) on public.profiles to authenticated;

revoke all on public.artist_profiles from anon, authenticated;
grant select on public.artist_profiles to authenticated;
grant insert (user_id, artist_name, biography, disciplines, portfolio_url) on public.artist_profiles to authenticated;
grant select on public.artist_profiles to anon;
grant update (artist_name, biography, disciplines, portfolio_url) on public.artist_profiles to authenticated;

revoke all on public.artworks from anon, authenticated;
grant select on public.artworks to anon, authenticated;
grant insert on public.artworks to authenticated;
grant update (title, description, category, medium, dimensions, year_created, price_kes, currency, image_paths, provenance_note, ownership_declaration, status) on public.artworks to authenticated;

-- Approved listings are visible; creators can see their own submissions.
drop policy if exists "published art public read" on public.artworks;
drop policy if exists "artist own art read" on public.artworks;
create policy "approved artwork is visible" on public.artworks
for select to anon, authenticated using (status = 'APPROVED');
create policy "artist reads own submissions" on public.artworks
for select to authenticated using ((select auth.uid()) = artist_user_id);

-- Only an owner may create or update their own artwork; moderation columns remain ungranted.
drop policy if exists "artist create own draft" on public.artworks;
create policy "artist creates own draft" on public.artworks
for insert to authenticated
with check ((select auth.uid()) = artist_user_id and status = 'DRAFT' and reviewed_at is null and reviewed_by is null);

drop policy if exists "artist edit own draft" on public.artworks;
create policy "artist edits own submission" on public.artworks
for update to authenticated
using ((select auth.uid()) = artist_user_id and status in ('DRAFT','REJECTED'))
with check ((select auth.uid()) = artist_user_id and status in ('DRAFT','SUBMITTED','REJECTED'));

-- Private artwork objects: each account can read/delete only its own files.
-- Approved artwork objects can be fetched by visitors through the Storage API.
drop policy if exists "artist uploads own artwork" on storage.objects;
drop policy if exists "artist reads own artwork files" on storage.objects;
drop policy if exists "artist deletes own artwork files" on storage.objects;
create policy "owner uploads artwork files" on storage.objects
for insert to authenticated
with check (bucket_id = 'artworks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner or approved artwork reads files" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'artworks'
  and (
    (select auth.uid())::text = (storage.foldername(name))[1]
    or exists (
      select 1 from public.artworks a
      where a.status = 'APPROVED'
        and a.image_paths @> array[name]
    )
  )
);
create policy "owner deletes artwork files" on storage.objects
for delete to authenticated
using (bucket_id = 'artworks' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Allow a signed-in artist to remove only their own saved rows.
grant select, insert, delete on public.artwork_saves to authenticated;
grant insert on public.enquiries to anon, authenticated;
grant select on public.enquiries to authenticated;
