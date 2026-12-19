const ALLOWED_ORIGINS = new Set(["https://artske.vercel.app","https://arts-ke.vercel.app","https://arts-ke-git-feature-arts-ke-redesign-mycogoldafrica.vercel.app"]);
module.exports = async function handler(req,res) {
  res.setHeader("Cache-Control","public, max-age=60, stale-while-revalidate=300");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed."});}
  const origin=req.headers.origin;
  if(origin&&!ALLOWED_ORIGINS.has(origin))return res.status(403).json({error:"Request origin not allowed."});
  const supabaseUrl=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey=process.env.SUPABASE_ANON_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!supabaseUrl||!anonKey)return res.status(503).json({error:"Catalogue service unavailable."});
  try {
    const upstream=await fetch(new URL("/functions/v1/artwork-catalogue",supabaseUrl),{method:"GET",headers:{apikey:anonKey,Authorization:"Bearer "+anonKey,...(origin?{Origin:origin}:{})}});
    const data=await upstream.json().catch(()=>({}));
    return res.status(upstream.status).json(data);
  } catch(error) {
    console.error("artwork-catalogue: Edge Function request failed",error);
    return res.status(502).json({error:"Catalogue is temporarily unavailable."});
  }
};