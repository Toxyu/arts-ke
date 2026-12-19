begin;
revoke all on function public.sync_auction_statuses() from public, anon, authenticated;
grant execute on function public.sync_auction_statuses() to service_role;
commit;
