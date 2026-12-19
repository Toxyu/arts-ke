import { ApiRequest, ApiResponse, applySecurityHeaders, bearerToken, enforceOrigin, getSupabasePublicConfig, verifySupabaseUser } from "../../src/server/http.js";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function isAdmin(config:{url:string;key:string},token:string,userId:string):Promise<boolean>{
 const response=await fetch(config.url+"/rest/v1/user_roles?user_id=eq."+userId+"&role=in.(ADMIN,SUPER_ADMIN)&select=role",{headers:{apikey:config.key,Authorization:"Bearer "+token,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
 if(!response.ok)return false;const rows=await response.json() as unknown[];return Array.isArray(rows)&&rows.length>0;
}
export default async function handler(req:ApiRequest,res:ApiResponse):Promise<void>{
 applySecurityHeaders(res);if(!enforceOrigin(req,res))return;
 if(req.method==="OPTIONS"){res.status(200).json({success:true});return;}
 if(req.method!=="GET"&&req.method!=="POST"){res.setHeader("Allow","GET, POST, OPTIONS");res.status(405).json({success:false,error:"Method not allowed."});return;}
 const token=bearerToken(req);if(!token){res.status(401).json({success:false,error:"Administrator sign-in is required."});return;}
 const config=getSupabasePublicConfig();if(!config){res.status(503).json({success:false,error:"Moderation service is not configured."});return;}
 try{
  const user=await verifySupabaseUser(config,token);
  if(!user||!user.email_confirmed_at){res.status(401).json({success:false,error:"Confirm your email and sign in."});return;}
  if(!await isAdmin(config,token,user.id)){res.status(403).json({success:false,error:"Administrator permission is required."});return;}
  if(req.method==="GET"){
   const headers={apikey:config.key,Authorization:"Bearer "+token,Accept:"application/json"};
   const [aw,ar,en,approved]=await Promise.all([
    fetch(config.url+"/rest/v1/artworks?status=in.(SUBMITTED,UNDER_REVIEW)&select=id,title,category,artist_user_id,submitted_at,artist_profiles!inner(artist_name,verification_status)&order=submitted_at.asc&limit=100",{headers,signal:AbortSignal.timeout(8000)}),
    fetch(config.url+"/rest/v1/artist_profiles?verification_status=eq.PENDING&select=user_id,artist_name,biography,disciplines,portfolio_url,created_at&order=created_at.asc&limit=100",{headers,signal:AbortSignal.timeout(8000)}),
    fetch(config.url+"/rest/v1/enquiries?status=in.(NEW,IN_REVIEW)&select=id,sender_name,sender_email,artwork_id,topic,message,status,created_at&order=created_at.desc&limit=100",{headers,signal:AbortSignal.timeout(8000)}),
    fetch(config.url+"/rest/v1/artworks?status=eq.APPROVED&select=id,title,category,artist_profiles!inner(artist_name,verification_status)&order=created_at.desc&limit=100",{headers,signal:AbortSignal.timeout(8000)})
   ]);
   if(!aw.ok||!ar.ok||!en.ok||!approved.ok){res.status(502).json({success:false,error:"Moderation queue could not be loaded."});return;}
   const [artworks,artists,enquiries,approvedArtworks]=await Promise.all([aw.json(),ar.json(),en.json(),approved.json()]);
   res.status(200).json({success:true,data:{artworks,artists,enquiries,approvedArtworks}});return;
  }
  const body=req.body as Record<string,unknown>|null,action=body?.action,id=body?.id;
  if(!body||Object.keys(body).some(k=>!["action","id","status"].includes(k))||typeof action!=="string"||!UUID.test(String(id??""))){res.status(400).json({success:false,error:"Invalid moderation action."});return;}
  let url="",patch:Record<string,unknown>={};
  if(action==="verify_artist"||action==="reject_artist"){
   const moderation=await fetch(config.url+"/rest/v1/rpc/moderate_artist_profile",{method:"POST",headers:{apikey:config.key,Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({p_user_id:id,p_verification_status:action==="verify_artist"?"VERIFIED":"REJECTED"}),signal:AbortSignal.timeout(8000)});
   if(!moderation.ok){res.status(moderation.status===403?403:502).json({success:false,error:"Artist verification could not be updated."});return;}
   const rows=await moderation.json() as unknown[];
   if(!Array.isArray(rows)||!rows.length){res.status(404).json({success:false,error:"Artist profile was not found."});return;}
   res.status(200).json({success:true,data:rows[0]});return;
  }
  else if(action==="approve_artwork"||action==="reject_artwork"){
   if(action==="approve_artwork"){
    const check=await fetch(config.url+"/rest/v1/artworks?id=eq."+id+"&select=id,artist_profiles!inner(verification_status)",{headers:{apikey:config.key,Authorization:"Bearer "+token,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
    const rows=check.ok?await check.json() as Array<Record<string,unknown>>:[],artist=rows[0]?.artist_profiles as Record<string,unknown>|undefined;
    if(!rows.length||artist?.verification_status!=="VERIFIED"){res.status(409).json({success:false,error:"Verify the artist before approving this artwork."});return;}
   }
   url=config.url+"/rest/v1/artworks?id=eq."+id;patch={status:action==="approve_artwork"?"APPROVED":"REJECTED",reviewed_at:new Date().toISOString(),reviewed_by:user.id};
  }else if(action==="update_enquiry"&&["NEW","IN_REVIEW","RESPONDED","CLOSED"].includes(String(body.status))){url=config.url+"/rest/v1/enquiries?id=eq."+id;patch={status:body.status};}
  else{res.status(400).json({success:false,error:"Unsupported moderation action."});return;}
  const update=await fetch(url+"&select=*",{method:"PATCH",headers:{apikey:config.key,Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json",Prefer:"return=representation"},body:JSON.stringify(patch),signal:AbortSignal.timeout(8000)});
  if(!update.ok){res.status(update.status===403?403:502).json({success:false,error:"Moderation update could not be saved."});return;}
  const rows=await update.json() as unknown[];if(!Array.isArray(rows)||!rows.length){res.status(404).json({success:false,error:"The requested record was not found or was not updated."});return;}
  res.status(200).json({success:true,data:rows[0]});
 }catch(error){console.error("admin-moderation",error instanceof Error?error.name:"unknown");res.status(502).json({success:false,error:"Moderation service is temporarily unavailable."});}
}