-- Lock artist-interest intake behind the server-only service role.
-- The public browser must never write directly to this table.
revoke all on table public.artist_interests from anon, authenticated;
grant select, insert on table public.artist_interests to service_role;

drop policy if exists "Public can submit artist interest" on public.artist_interests;
drop policy if exists "Service role can read artist interests" on public.artist_interests;
drop policy if exists "Service role can manage artist interests" on public.artist_interests;
create policy "Service role can manage artist interests"
  on public.artist_interests
  for all
  to service_role
  using (true)
  with check (true);

create table if not exists public.artist_interest_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count > 0)
);
alter table public.artist_interest_rate_limits enable row level security;
revoke all on table public.artist_interest_rate_limits from anon, authenticated;
grant all on table public.artist_interest_rate_limits to service_role;

create or replace function public.consume_artist_interest_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if p_ip_hash is null or length(p_ip_hash) <> 64 then
    return false;
  end if;
  insert into public.artist_interest_rate_limits (ip_hash, window_started_at, request_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
    set window_started_at = case
          when public.artist_interest_rate_limits.window_started_at < now() - interval '1 hour' then now()
          else public.artist_interest_rate_limits.window_started_at
        end,
        request_count = case
          when public.artist_interest_rate_limits.window_started_at < now() - interval '1 hour' then 1
          else public.artist_interest_rate_limits.request_count + 1
        end;
  select request_count <= 5 into allowed
    from public.artist_interest_rate_limits where ip_hash = p_ip_hash;
  return coalesce(allowed, false);
end;
$$;
revoke all on function public.consume_artist_interest_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_artist_interest_rate_limit(text) to service_role;
