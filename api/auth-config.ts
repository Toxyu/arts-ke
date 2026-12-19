import { ApiRequest, ApiResponse, applySecurityHeaders } from "../src/server/http.js";
export default function handler(req: ApiRequest, res: ApiResponse): void {
  applySecurityHeaders(res);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET"); res.status(405).json({ error: "Method not allowed." }); return;
  }
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!rawUrl || !anonKey) { res.status(503).json({ error: "Account services are not configured." }); return; }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".supabase.co")) throw new Error("Invalid Supabase URL");
    res.status(200).json({ url: parsed.origin, anonKey });
  } catch { res.status(503).json({ error: "Account services are not configured." }); }
}
