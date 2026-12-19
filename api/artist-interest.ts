import { ApiRequest, ApiResponse, applySecurityHeaders, getSupabasePublicConfig, header, isAllowedOrigin } from "../src/server/http.js";
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST"); res.status(405).json({ success: false, error: "Method not allowed." }); return;
  }
  const origin = header(req, "origin");
  if (!origin || !isAllowedOrigin(origin)) {
    res.status(403).json({ success: false, error: "Request origin not allowed." }); return;
  }
  if (!header(req, "content-type").toLowerCase().includes("application/json")) {
    res.status(415).json({ success: false, error: "Content-Type must be application/json." }); return;
  }
  if (!isRecord(req.body)) {
    res.status(400).json({ success: false, error: "Invalid submission." }); return;
  }
  const payload = JSON.stringify(req.body);
  if (new TextEncoder().encode(payload).byteLength > 8192) {
    res.status(413).json({ success: false, error: "Submission is too large." }); return;
  }
  const config = getSupabasePublicConfig();
  if (!config) {
    res.status(503).json({ success: false, error: "Submission service is temporarily unavailable." }); return;
  }
  try {
    const upstream = await fetch(new URL("/functions/v1/artist-interest", config.url), {
      method: "POST",
      headers: { apikey: config.key, Authorization: "Bearer " + config.key, "Content-Type": "application/json", Origin: "https://artske.vercel.app" },
      body: payload,
      signal: AbortSignal.timeout(8000),
    });
    const result: unknown = await upstream.json().catch(() => ({}));
    res.status(upstream.status).json(result);
  } catch (error) {
    console.error("artist-interest: Edge Function request failed", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ success: false, error: "Submission service is temporarily unavailable." });
  }
}
