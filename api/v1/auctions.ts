import { ApiRequest, ApiResponse, applySecurityHeaders, bearerToken, enforceOrigin, getSupabasePublicConfig, verifySupabaseUser } from "../../src/server/http.js";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SELECT="id,artwork_id,starts_at,ends_at,starting_bid_minor,reserve_price_minor,min_increment_minor,currency,highest_bid_minor,status,created_at,artworks!inner(id,title,category,artist_user_id,artist_profiles!inner(artist_name,verification_status))";
export default async function handler(req:ApiRequest,res:ApiResponse):Promise<void>{
 applySecurityHeaders(res,req.method==="GET"?"public, max-age=15, stale-while-revalidate=30":"no-store");
 if(!enforceOrigin(req,res))return;
 if(req.method==="OPTIONS"){res.status(200).json({success:true});return;}
 const config=getSupabasePublicConfig();
 if(!config){res.status(503).json({success:false,error:"Auction service is not configured."});return;}
 if(req.method==="GET"){
  try{
   const sync=await fetch(config.url+"/functions/v1/auction-schedule-sync",{method:"POST",headers:{apikey:config.key,Authorization:"Bearer "+config.key,"Content-Type":"application/json",Accept:"application/json"},body:"{}",signal:AbortSignal.timeout(8000)});
   if(!sync.ok){res.status(502).json({success:false,error:"Auction schedule could not be refreshed."});return;}
   const url=config.url+"/rest/v1/auctions?select="+encodeURIComponent(SELECT)+"&status=in.(SCHEDULED,LIVE,ENDED)&order=starts_at.asc&limit=60";
   const upstream=await fetch(url,{headers:{apikey:config.key,Authorization:"Bearer "+config.key,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
   if(!upstream.ok){res.status(502).json({success:false,error:"Auctions could not be loaded."});return;}
   const rows=await upstream.json() as Array<Record<string,unknown>>;
   const data=rows.map(row=>{
    const artwork=row.artworks as Record<string,unknown>|undefined;
    const artist=artwork?.artist_profiles as Record<string,unknown>|undefined;
    const end=new Date(String(row.ends_at));
    return {id:row.id,artwork_id:row.artwork_id,title:artwork?.title??"Artwork",category:artwork?.category??"Art",artist:artist?.artist_name??"Verified artist",starts_at:row.starts_at,ends_at:row.ends_at,status:end.getTime()<=Date.now()?"ENDED":row.status,starting_bid_minor:row.starting_bid_minor,highest_bid_minor:row.highest_bid_minor,min_increment_minor:row.min_increment_minor,currency:row.currency};
   });
   res.status(200).json({success:true,data});
  }catch(error){console.error("auctions-list",error instanceof Error?error.name:"unknown");res.status(502).json({success:false,error:"Auction service is temporarily unavailable."});}
  return;
 }
 if(req.method!=="POST"){res.setHeader("Allow","GET, POST, OPTIONS");res.status(405).json({success:false,error:"Method not allowed."});return;}
 const token=bearerToken(req);
 if(!token){res.status(401).json({success:false,error:"Sign in to create an auction."});return;}
 const body=req.body as Record<string,unknown>|null;
 if(body?.action==="bid"){
  const auctionId=body.auction_id,amount=Number(body.amount_minor);
  if(Object.keys(body).some(key=>!["action","auction_id","amount_minor"].includes(key))||!UUID.test(String(auctionId??""))||!Number.isSafeInteger(amount)||amount<=0){res.status(400).json({success:false,error:"Enter a valid auction and bid amount."});return;}
  try{
   const user=await verifySupabaseUser(config,token);
   if(!user||!user.email_confirmed_at){res.status(401).json({success:false,error:"Confirm your email before bidding."});return;}
   const bid=await fetch(config.url+"/rest/v1/rpc/place_auction_bid",{method:"POST",headers:{apikey:config.key,Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({p_auction_id:auctionId,p_amount_minor:amount}),signal:AbortSignal.timeout(10000)});
   const result=await bid.json().catch(()=>({})) as unknown;
   if(!bid.ok){const detail=typeof result==="object"&&result!==null&&"message" in result?String((result as {message:unknown}).message):"Your bid could not be accepted.";res.status(bid.status===401?401:bid.status===403?403:bid.status===404?404:409).json({success:false,error:detail});return;}
   res.status(201).json({success:true,data:Array.isArray(result)?result[0]:result});
  }catch(error){console.error("auction-bid",error instanceof Error?error.name:"unknown");res.status(502).json({success:false,error:"Bidding service is temporarily unavailable."});}
  return;
 }
 if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).some(key=>!["action","artwork_id","starts_at","ends_at","starting_bid_minor","reserve_price_minor","min_increment_minor","currency"].includes(key))){res.status(400).json({success:false,error:"Invalid auction details."});return;}
 if(!UUID.test(String(body.artwork_id??""))){res.status(400).json({success:false,error:"Choose a valid approved artwork."});return;}
 const start=Date.parse(String(body.starts_at??"")),end=Date.parse(String(body.ends_at??"")),now=Date.now();
 const starting=Number(body.starting_bid_minor),increment=body.min_increment_minor===undefined?100:Number(body.min_increment_minor);
 const reserve=body.reserve_price_minor==null||body.reserve_price_minor===""?null:Number(body.reserve_price_minor);
 const currency=body.currency===undefined?"KES":body.currency;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<now-60000||end<=start||end-start<300000||end-start>2592000000||!Number.isSafeInteger(starting)||starting<=0||!Number.isSafeInteger(increment)||increment<=0||(reserve!==null&&(!Number.isSafeInteger(reserve)||reserve<starting))||!["KES","USD","EUR"].includes(String(currency))){res.status(400).json({success:false,error:"Check the dates, 5-minute to 30-day duration, currency and bid amounts."});return;}
 try{
  const user=await verifySupabaseUser(config,token);
  if(!user||!user.email_confirmed_at){res.status(401).json({success:false,error:"Confirm your email and sign in first."});return;}
  const roleResponse=await fetch(config.url+"/rest/v1/user_roles?user_id=eq."+user.id+"&role=in.(AUCTION_MANAGER,ADMIN,SUPER_ADMIN)&select=role",{headers:{apikey:config.key,Authorization:"Bearer "+token,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
  const roles=roleResponse.ok?await roleResponse.json() as unknown[]:[];
  if(!Array.isArray(roles)||!roles.length){res.status(403).json({success:false,error:"Auction manager permission is required."});return;}
  const artworkResponse=await fetch(config.url+"/rest/v1/artworks?id=eq."+body.artwork_id+"&status=eq.APPROVED&select=id,artist_user_id,currency,artist_profiles!inner(verification_status)",{headers:{apikey:config.key,Authorization:"Bearer "+token,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
  const artworks=artworkResponse.ok?await artworkResponse.json() as Array<Record<string,unknown>>:[];
  const artist=artworks[0]?.artist_profiles as Record<string,unknown>|undefined;
  if(!artworks[0]||artist?.verification_status!=="VERIFIED"){res.status(409).json({success:false,error:"Only approved works by verified artists can enter an auction."});return;}
  const status=start<=now?"LIVE":"SCHEDULED";
  const insert=await fetch(config.url+"/rest/v1/auctions?select=id,artwork_id,starts_at,ends_at,starting_bid_minor,min_increment_minor,currency,status",{method:"POST",headers:{apikey:config.key,Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json",Prefer:"return=representation"},body:JSON.stringify({artwork_id:body.artwork_id,created_by:user.id,starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString(),starting_bid_minor:starting,reserve_price_minor:reserve,min_increment_minor:increment,currency,status}),signal:AbortSignal.timeout(8000)});
  if(!insert.ok){res.status(502).json({success:false,error:"Auction could not be created. Check your permissions and artwork status."});return;}
  const created=await insert.json() as unknown[];
  if(!Array.isArray(created)||!created[0]){res.status(502).json({success:false,error:"Auction creation was not confirmed."});return;}
  res.status(201).json({success:true,data:created[0]});
 }catch(error){console.error("auction-create",error instanceof Error?error.name:"unknown");res.status(502).json({success:false,error:"Auction service is temporarily unavailable."});}
}