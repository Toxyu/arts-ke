import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins = new Set(["https://artske.vercel.app","https://arts-ke.vercel.app","https://arts-ke-git-feature-arts-ke-redesign-mycogoldafrica.vercel.app"]);
function response(status:number, payload:unknown, origin?:string|null) {
  const headers=new Headers({"Content-Type":"application/json","Cache-Control":"public, max-age=60, stale-while-revalidate=300","X-Content-Type-Options":"nosniff"});
  if(origin&&allowedOrigins.has(origin)){headers.set("Access-Control-Allow-Origin",origin);headers.set("Vary","Origin");}
  return new Response(JSON.stringify(payload),{status,headers});
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin");
  if(req.method==="OPTIONS"){
    if(!origin||!allowedOrigins.has(origin))return response(403,{error:"Origin not allowed."});
    return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Max-Age":"86400","Vary":"Origin"}});
  }
  if(req.method!=="GET")return response(405,{error:"Method not allowed."},origin);
  if(origin&&!allowedOrigins.has(origin))return response(403,{error:"Origin not allowed."},origin);
  try{
    const url=Deno.env.get("SUPABASE_URL");
    const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||(Deno.env.get("SUPABASE_SECRET_KEYS")?JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default:null);
    if(!url||!secret)return response(503,{error:"Catalogue service unavailable."},origin);
    const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
    const {data,error}=await admin.from("artworks")
      .select("id,title,description,category,medium,dimensions,year_created,price_kes,currency,image_paths,artist_profiles!inner(artist_name,biography,verification_status)")
      .eq("status","APPROVED")
      .eq("artist_profiles.verification_status","VERIFIED")
      .order("created_at",{ascending:false})
      .limit(60);
    if(error){console.error("catalogue: database query failed",error.code);return response(502,{error:"Catalogue is temporarily unavailable."},origin);}
    const paths=Array.from(new Set((data||[]).flatMap((item:any)=>Array.isArray(item.image_paths)?item.image_paths:[])));
    let imageMap:Record<string,string>={};
    if(paths.length){
      const {data:signed,error:signedError}=await admin.storage.from("artworks").createSignedUrls(paths,3600);
      if(signedError){console.error("catalogue: image signing failed",signedError.message);}
      else for(const item of signed||[])if(item.path&&item.signedUrl)imageMap[item.path]=item.signedUrl;
    }
    const items=(data||[]).map((item:any)=>({
      id:item.id,title:item.title,description:item.description,category:item.category,
      medium:item.medium,dimensions:item.dimensions,year_created:item.year_created,
      price_kes:item.price_kes,currency:item.currency,
      artist:item.artist_profiles?.artist_name||"Verified artist",
      artist_bio:item.artist_profiles?.biography||null,
      image_urls:(Array.isArray(item.image_paths)?item.image_paths:[]).map((path:string)=>imageMap[path]).filter(Boolean)
    }));
    return response(200,{items,count:items.length},origin);
  }catch(error){
    console.error("catalogue: unexpected error",error instanceof Error?error.message:"unknown");
    return response(500,{error:"Catalogue is temporarily unavailable."},origin);
  }
});