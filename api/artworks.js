const PRODUCTION_ORIGINS = new Set([
  "https://artske.vercel.app",
  "https://arts-ke.vercel.app",
]);
function configuredOrigins() {
  const origins = new Set(PRODUCTION_ORIGINS);
  for (const candidate of [process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_URL && "https://" + process.env.VERCEL_URL]) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === "https:" && url.hostname) origins.add(url.origin);
    } catch {}
  }
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return origins;
}
module.exports = async function handler(req,res) {
  res.setHeader("Cache-Control","public, max-age=60, stale-while-revalidate=300");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed."});}
  const origin=req.headers.origin;
  if(origin&&!configuredOrigins().has(origin))return res.status(403).json({error:"Request origin not allowed."});
  const supabaseUrl=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey=process.env.SUPABASE_ANON_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!supabaseUrl||!anonKey)return res.status(503).json({error:"Catalogue service unavailable."});
  try {
    const upstream=await fetch(new URL("/functions/v1/artwork-catalogue",supabaseUrl),{method:"GET",headers:{apikey:anonKey,Authorization:"Bearer "+anonKey,Origin:"https://artske.vercel.app"}});
    const data=await upstream.json().catch(()=>({}));
    return res.status(upstream.status).json(data);
  } catch(error) {
    console.error("artwork-catalogue: Edge Function request failed",error);
    return res.status(502).json({error:"Catalogue is temporarily unavailable."});
  }
};
