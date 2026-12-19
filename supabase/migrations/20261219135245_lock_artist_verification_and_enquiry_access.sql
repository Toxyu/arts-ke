begin;
revoke insert, update on public.artist_profiles from authenticated;
grant select on public.artist_profiles to anon, authenticated;
grant insert (user_id,artist_name,biography,disciplines,portfolio_url) on public.artist_profiles to authenticated;
grant update (user_id,artist_name,biography,disciplines,portfolio_url) on public.artist_profiles to authenticated;

create or replace function public.moderate_artist_profile(p_user_id uuid,p_verification_status text)
returns table(user_id uuid,verification_status text)
language plpgsql
security definer
set search_path=''
as $$
declare v_actor uuid;
begin
 v_actor:=auth.uid();
 if v_actor is null then raise exception using errcode='28000',message='Administrator sign-in required.'; end if;
 if p_verification_status not in ('PENDING','VERIFIED','REJECTED') then raise exception using errcode='22023',message='Invalid verification status.'; end if;
 if not exists(select 1 from public.user_roles ur where ur.user_id=v_actor and ur.role in ('ADMIN'::public.arts_ke_role,'SUPER_ADMIN'::public.arts_ke_role)) then
  raise exception using errcode='42501',message='Administrator permission is required.';
 end if;
 return query update public.artist_profiles ap set verification_status=p_verification_status where ap.user_id=p_user_id returning ap.user_id,ap.verification_status;
 if not found then raise exception using errcode='P0002',message='Artist profile not found.'; end if;
end;
$$;
revoke all on function public.moderate_artist_profile(uuid,text) from public,anon;
grant execute on function public.moderate_artist_profile(uuid,text) to authenticated;

drop policy if exists "enquiry insert" on public.enquiries;
create policy "enquiry insert" on public.enquiries for insert to authenticated
with check (sender_user_id is null or sender_user_id=(select auth.uid()));
revoke insert on public.enquiries from anon;
grant insert on public.enquiries to authenticated;
commit;