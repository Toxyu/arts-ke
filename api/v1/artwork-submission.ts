import {
  ApiRequest, ApiResponse, applySecurityHeaders, bearerToken, enforceOrigin, getSupabasePublicConfig,
} from "../../src/server/http.js";

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceOrigin(req, res)) return;
  if (req.method === "OPTIONS") { res.status(200).json({ success: true }); return; }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(405).json({ success: false, error: "Method not allowed." });
    return;
  }
  const token = bearerToken(req);
  if (!token) { res.status(401).json({ success: false, error: "Sign in before submitting artwork." }); return; }
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    res.status(400).json({ success: false, error: "Invalid artwork submission." });
    return;
  }
  const payload = JSON.stringify(req.body);
  if (new TextEncoder().encode(payload).byteLength > 20_000) {
    res.status(413).json({ success: false, error: "Artwork submission is too large." });
    return;
  }
  const config = getSupabasePublicConfig();
  if (!config) { res.status(503).json({ success: false, error: "Artwork submission is not configured." }); return; }
  try {
    const upstream = await fetch(config.url + "/functions/v1/artwork-submission", {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: payload,
      signal: AbortSignal.timeout(15000),
    });
    const result: unknown = await upstream.json().catch(() => ({}));
    res.status(upstream.status).json(result);
  } catch (error) {
    console.error("artwork-submission-proxy", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ success: false, error: "Artwork submission service is temporarily unavailable." });
  }
}
