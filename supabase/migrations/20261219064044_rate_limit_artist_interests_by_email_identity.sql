-- Change rate limiting from a spoofable forwarded-IP identifier to a keyed,
-- normalized-email identity. Preserve existing counters during the rename.
alter table public.artist_interest_rate_limits
  rename column ip_hash to identity_hash;

drop function if exists public.consume_artist_interest_rate_limit(text);

create function public.consume_artist_interest_rate_limit(p_identity_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if p_identity_hash is null or length(p_identity_hash) <> 64 then
    return false;
  end if;
  insert into public.artist_interest_rate_limits (identity_hash, window_started_at, request_count)
  values (p_identity_hash, now(), 1)
  on conflict (identity_hash) do update
    set window_started_at = case
          when public.artist_interest_rate_limits.window_started_at < now() - interval '1 hour' then now()
          else public.artist_interest_rate_limits.window_started_at
        end,
        request_count = case
          when public.artist_interest_rate_limits.window_started_at < now() - interval '1 hour' then 1
          else public.artist_interest_rate_limits.request_count + 1
        end;
  select request_count <= 5 into allowed
    from public.artist_interest_rate_limits where identity_hash = p_identity_hash;
  return coalesce(allowed, false);
end;
$$;
revoke all on function public.consume_artist_interest_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_artist_interest_rate_limit(text) to service_role;
