import { ApiRequest, ApiResponse, applySecurityHeaders, bearerToken, enforceOrigin, getSupabasePublicConfig, verifySupabaseUser } from "../../src/server/http.js";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export default async function handler(req:ApiRequest,res:ApiResponse):Promise<void>{
 applySecurityHeaders(res);
 if(!enforceOrigin(req,res))return;
 if(req.method==="OPTIONS"){res.status(200).json({success:true});return;}
 if(req.method!=="POST"){res.setHeader("Allow","POST, OPTIONS");res.status(405).json({success:false,error:"Method not allowed."});return;}
 const token=bearerToken(req);
 if(!token){res.status(401).json({success:false,error:"Sign in before placing a bid."});return;}
 const body=req.body as Record<string,unknown>|null;
 const auctionId=body?.auction_id,amount=Number(body?.amount_minor);
 if(!body||Object.keys(body).some(key=>!["auction_id","amount_minor"].includes(key))||!UUID.test(String(auctionId??""))||!Number.isSafeInteger(amount)||amount<=0){res.status(400).json({success:false,error:"Enter a valid auction and bid amount."});return;}
 const config=getSupabasePublicConfig();
 if(!config){res.status(503).json({success:false,error:"Bidding service is not configured."});return;}
 try{
  const user=await verifySupabaseUser(config,token);
  if(!user||!user.email_confirmed_at){res.status(401).json({success:false,error:"Confirm your email before bidding."});return;}
  const response=await fetch(config.url+"/rest/v1/rpc/place_auction_bid",{method:"POST",headers:{apikey:config.key,Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({p_auction_id:auctionId,p_amount_minor:amount}),signal:AbortSignal.timeout(10000)});
  const result=await response.json().catch(()=>({})) as unknown;
  if(!response.ok){const detail=typeof result==="object"&&result!==null&&"message" in result?String((result as {message:unknown}).message):"Your bid could not be accepted.";res.status(response.status===401?401:response.status===403?403:response.status===404?404:409).json({success:false,error:detail});return;}
  const row=Array.isArray(result)?result[0]:result;
  res.status(201).json({success:true,data:row});
 }catch(error){console.error("auction-bid",error instanceof Error?error.name:"unknown");res.status(502).json({success:false,error:"Bidding service is temporarily unavailable."});}
}