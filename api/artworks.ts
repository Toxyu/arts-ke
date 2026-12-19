import { ApiRequest, ApiResponse, applySecurityHeaders, getSupabasePublicConfig, header, isAllowedOrigin } from "../src/server/http.js";
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res, "public, max-age=60, stale-while-revalidate=300");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET"); res.status(405).json({ error: "Method not allowed." }); return;
  }
  const origin = header(req, "origin");
  if (origin && !isAllowedOrigin(origin)) {
    res.status(403).json({ error: "Request origin not allowed." }); return;
  }
  const config = getSupabasePublicConfig();
  if (!config) { res.status(503).json({ error: "Catalogue service unavailable." }); return; }
  try {
    const upstream = await fetch(new URL("/functions/v1/artwork-catalogue", config.url), {
      method: "GET",
      headers: { apikey: config.key, Authorization: "Bearer " + config.key, Origin: "https://artske.vercel.app" },
      signal: AbortSignal.timeout(8000),
    });
    const data: unknown = await upstream.json().catch(() => ({}));
    res.status(upstream.status).json(data);
  } catch (error) {
    console.error("artwork-catalogue: Edge Function request failed", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ error: "Catalogue is temporarily unavailable." });
  }
}
