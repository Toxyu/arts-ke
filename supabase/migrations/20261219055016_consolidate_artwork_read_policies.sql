drop policy if exists "approved artwork is visible" on public.artworks;
drop policy if exists "artist reads own submissions" on public.artworks;
create policy "artwork visibility" on public.artworks
for select to anon
using (status = 'APPROVED');
create policy "artwork visibility for signed in users" on public.artworks
for select to authenticated
using (status = 'APPROVED' or (select auth.uid()) = artist_user_id);
