begin;
create unique index if not exists auctions_one_active_per_artwork
on public.auctions(artwork_id)
where status in('SCHEDULED','LIVE');

create or replace function public.sync_auction_statuses()
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
 update public.auctions set status='ENDED',updated_at=now()
 where status in('SCHEDULED','LIVE') and ends_at<=now();
 update public.auctions set status='LIVE',updated_at=now()
 where status='SCHEDULED' and starts_at<=now() and ends_at>now();
end;
$$;
revoke all on function public.sync_auction_statuses() from public,authenticated;
grant execute on function public.sync_auction_statuses() to anon;

create or replace function public.place_auction_bid(p_auction_id uuid,p_amount_minor bigint)
returns table(bid_id uuid,highest_bid_minor bigint,ends_at timestamptz)
language plpgsql
security definer
set search_path=''
as $$
declare v_user_id uuid; v_email_confirmed_at timestamptz; v_auction public.auctions%rowtype; v_minimum bigint; v_bid_id uuid; v_new_end timestamptz;
begin
 v_user_id:=auth.uid();
 if v_user_id is null then raise exception using errcode='28000',message='Sign in before placing a bid.'; end if;
 select u.email_confirmed_at into v_email_confirmed_at from auth.users u where u.id=v_user_id;
 if v_email_confirmed_at is null then raise exception using errcode='42501',message='Confirm your email before bidding.'; end if;
 if p_amount_minor is null or p_amount_minor<=0 then raise exception using errcode='22023',message='Enter a valid bid amount.'; end if;
 select a.* into v_auction from public.auctions a where a.id=p_auction_id for update;
 if not found then raise exception using errcode='P0002',message='Auction not found.'; end if;
 if v_auction.status not in('LIVE','SCHEDULED') or v_auction.starts_at>now() or v_auction.ends_at<=now() then raise exception using errcode='55000',message='This auction is not currently accepting bids.'; end if;
 if v_auction.created_by=v_user_id or exists(select 1 from public.artworks aw where aw.id=v_auction.artwork_id and aw.artist_user_id=v_user_id) then raise exception using errcode='42501',message='You cannot bid on your own artwork or auction.'; end if;
 if exists(select 1 from public.artworks aw join public.artist_profiles ap on ap.user_id=aw.artist_user_id where aw.id=v_auction.artwork_id and (aw.status<>'APPROVED'::public.artwork_status or ap.verification_status<>'VERIFIED')) then raise exception using errcode='55000',message='This artwork is no longer eligible for auction.'; end if;
 v_minimum:=case when v_auction.highest_bid_minor is null then v_auction.starting_bid_minor else v_auction.highest_bid_minor+v_auction.min_increment_minor end;
 if p_amount_minor<v_minimum then raise exception using errcode='22023',message='The minimum next bid is '||v_minimum::text||' minor currency units.'; end if;
 insert into public.auction_bids(auction_id,bidder_user_id,amount_minor) values(v_auction.id,v_user_id,p_amount_minor) returning id into v_bid_id;
 v_new_end:=case when v_auction.ends_at-now()<=interval '2 minutes' then v_auction.ends_at+interval '2 minutes' else v_auction.ends_at end;
 update public.auctions set status='LIVE',highest_bid_minor=p_amount_minor,highest_bidder_user_id=v_user_id,ends_at=v_new_end,updated_at=now() where id=v_auction.id;
 return query select v_bid_id,p_amount_minor,v_new_end;
end;
$$;
revoke all on function public.place_auction_bid(uuid,bigint) from public,anon;
grant execute on function public.place_auction_bid(uuid,bigint) to authenticated;
commit;