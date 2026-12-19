import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins = new Set(["https://artske.vercel.app","https://arts-ke.vercel.app"]);
const roles = new Set(["Artist / creator","Collector / buyer","Interested in auctions","Gallery / organisation"]);
const baseHeaders = {"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function reply(status:number, body:Record<string,unknown>, origin?:string|null) {
  const headers = new Headers(baseHeaders);
  if (origin && allowedOrigins.has(origin)) { headers.set("Access-Control-Allow-Origin",origin); headers.set("Vary","Origin"); }
  return new Response(JSON.stringify(body),{status,headers});
}
Deno.serve(async (req:Request) => {
  const origin=req.headers.get("origin");
  if (req.method==="OPTIONS") {
    if (!origin || !allowedOrigins.has(origin)) return reply(403,{success:false,error:"Origin not allowed."});
    return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Max-Age":"86400","Vary":"Origin"}});
  }
  if (req.method!=="POST") return reply(405,{success:false,error:"Method not allowed."},origin);
  if (!origin || !allowedOrigins.has(origin)) return reply(403,{success:false,error:"Origin not allowed."});
  if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) return reply(415,{success:false,error:"Content-Type must be application/json."},origin);
  try {
    const raw=await req.text();
    if (new TextEncoder().encode(raw).byteLength>8192) return reply(413,{success:false,error:"Submission is too large."},origin);
    const body=JSON.parse(raw);
    if (!body || typeof body!=="object" || Array.isArray(body)) return reply(400,{success:false,error:"Invalid submission."},origin);
    if (typeof body.website==="string" && body.website.trim()) return reply(200,{success:true,message:"Thanks, we'll be in touch."},origin);
    const name=typeof body.name==="string"?body.name.trim():"";
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    const role=typeof body.role==="string"?body.role.trim():"";
    const portfolio=typeof body.portfolio_url==="string"?body.portfolio_url.trim():"";
    if(name.length<2||name.length>160)return reply(400,{success:false,error:"Enter your name (2–160 characters)."},origin);
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply(400,{success:false,error:"Enter a valid email address."},origin);
    if(!roles.has(role))return reply(400,{success:false,error:"Choose a valid interest category."},origin);
    if(portfolio){if(portfolio.length>2048)return reply(400,{success:false,error:"Portfolio URL is too long."},origin);try{const u=new URL(portfolio);if(!["http:","https:"].includes(u.protocol))throw new Error("protocol");}catch{return reply(400,{success:false,error:"Enter a valid portfolio URL beginning with https://."},origin);}}
    const supabaseUrl=Deno.env.get("SUPABASE_URL");
    const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||(Deno.env.get("SUPABASE_SECRET_KEYS")?JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default:null);
    if(!supabaseUrl||!serviceKey){console.error("artist-interest: privileged Supabase credentials unavailable");return reply(503,{success:false,error:"Submission service is temporarily unavailable."},origin);}
    // Rate-limit by a server-keyed hash of normalized email. Unlike forwarded IP headers,
    // a caller cannot bypass this by supplying a forged client-IP header.
    const bytes=new TextEncoder().encode(serviceKey+":"+email);
    const digest=await crypto.subtle.digest("SHA-256",bytes);
    const identityHash=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,"0")).join("");
    const admin=createClient(supabaseUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
    const {data:permitted,error:rateError}=await admin.rpc("consume_artist_interest_rate_limit",{p_identity_hash:identityHash});
    if(rateError){console.error("artist-interest: rate-limit RPC failed",rateError.code);return reply(503,{success:false,error:"Submission service is temporarily unavailable."},origin);}
    if(permitted!==true)return reply(429,{success:false,error:"Too many submissions for this email address. Please try again later."},origin);
    const {error:insertError}=await admin.from("artist_interests").insert({name,email,role,portfolio_url:portfolio||null});
    if(insertError){console.error("artist-interest: database insert failed",insertError.code);return reply(502,{success:false,error:"We couldn't save your interest right now. Please try again."},origin);}
    const resendKey=Deno.env.get("RESEND_API_KEY"), adminEmail=Deno.env.get("ADMIN_NOTIFICATION_EMAIL"), from=Deno.env.get("RESEND_FROM_EMAIL");
    if(resendKey&&adminEmail&&from){
      try {
        const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${resendKey}`,"Content-Type":"application/json"},body:JSON.stringify({from,to:[adminEmail],subject:"New ARTS KE enquiry",text:["A new enquiry was saved in ARTS KE.",`Name: ${name}`,`Email: ${email}`,`Role: ${role}`,`Portfolio: ${portfolio||"Not provided"}`].join("\n")})});
        if(!sent.ok)console.error("artist-interest: email notification failed",sent.status);
      } catch(error) { console.error("artist-interest: email notification request failed",error instanceof Error?error.message:"unknown"); }
    }
    return reply(200,{success:true,message:"Thanks, your enquiry has been received."},origin);
  } catch(error) {
    console.error("artist-interest: request failed",error instanceof Error?error.message:"unknown");
    return reply(400,{success:false,error:"Invalid request. Please check your details and try again."},origin);
  }
});
