const ALLOWED_ORIGINS = new Set([
  "https://artske.vercel.app",
  "https://arts-ke.vercel.app",
  "https://arts-ke-git-feature-arts-ke-redesign-mycogoldafrica.vercel.app",
]);
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({success:false,error:"Method not allowed."}); }
  const origin = req.headers.origin;
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return res.status(403).json({success:false,error:"Request origin not allowed."});
  if (!String(req.headers["content-type"] || "").toLowerCase().includes("application/json")) return res.status(415).json({success:false,error:"Content-Type must be application/json."});
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (JSON.stringify(body).length > 8192) return res.status(413).json({success:false,error:"Submission is too large."});
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return res.status(503).json({success:false,error:"Submission service is temporarily unavailable."});
  try {
    // Vercel's ingress appends the visitor address to x-forwarded-for.
    // Forward the right-most address so the Edge Function limits visitors,
    // not the Vercel server-to-server egress IP.
    const forwarded = req.headers["x-forwarded-for"];
    const forwardedList = (Array.isArray(forwarded) ? forwarded.join(",") : String(forwarded || "")).split(",").map(v => v.trim()).filter(Boolean);
    const clientIp = forwardedList[forwardedList.length - 1] || req.socket?.remoteAddress || "";
    const upstream = await fetch(new URL("/functions/v1/artist-interest", supabaseUrl), {
      method:"POST",
      headers:{apikey:anonKey,Authorization:`Bearer ${anonKey}`,"Content-Type":"application/json",Origin:origin,...(clientIp?{"x-artske-client-ip":clientIp}:{})},
      body:JSON.stringify(body)
    });
    const result = await upstream.json().catch(()=>({}));
    return res.status(upstream.status).json(result);
  } catch (error) {
    console.error("artist-interest: Edge Function request failed", error);
    return res.status(502).json({success:false,error:"Submission service is temporarily unavailable."});
  }
};