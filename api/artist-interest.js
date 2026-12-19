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
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({success:false,error:"Method not allowed."}); }
  const origin = req.headers.origin;
  if (!origin || !configuredOrigins().has(origin)) return res.status(403).json({success:false,error:"Request origin not allowed."});
  if (!String(req.headers["content-type"] || "").toLowerCase().includes("application/json")) return res.status(415).json({success:false,error:"Content-Type must be application/json."});
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (JSON.stringify(body).length > 8192) return res.status(413).json({success:false,error:"Submission is too large."});
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !anonKey) return res.status(503).json({success:false,error:"Submission service is temporarily unavailable."});
  try {
    const forwarded = req.headers["x-forwarded-for"];
    const forwardedList = (Array.isArray(forwarded) ? forwarded.join(",") : String(forwarded || "")).split(",").map(v => v.trim()).filter(Boolean);
    const clientIp = forwardedList[forwardedList.length - 1] || req.socket?.remoteAddress || "";
    const trustedOrigin = "https://artske.vercel.app";
    const upstream = await fetch(new URL("/functions/v1/artist-interest", supabaseUrl), {
      method:"POST",
      headers:{apikey:anonKey,Authorization:`Bearer ${anonKey}`,"Content-Type":"application/json",Origin:trustedOrigin,...(clientIp?{"x-artske-client-ip":clientIp}:{})},
      body:JSON.stringify(body)
    });
    const result = await upstream.json().catch(()=>({}));
    return res.status(upstream.status).json(result);
  } catch (error) {
    console.error("artist-interest: Edge Function request failed", error);
    return res.status(502).json({success:false,error:"Submission service is temporarily unavailable."});
  }
};
