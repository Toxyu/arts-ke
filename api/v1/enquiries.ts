import {
  ApiRequest, ApiResponse, applySecurityHeaders, bearerToken, enforceOrigin,
  getSupabasePublicConfig, verifySupabaseUser,
} from "../../src/server/http.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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
  if (!token) { res.status(401).json({ success: false, error: "Sign in to send an artwork enquiry." }); return; }
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    res.status(400).json({ success: false, error: "Invalid enquiry." }); return;
  }
  const body = req.body as Record<string, unknown>;
  const artworkId = body.artwork_id;
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!UUID.test(String(artworkId ?? "")) || topic.length < 3 || topic.length > 120 || message.length < 10 || message.length > 5000 ||
      Object.keys(body).some((key) => !["artwork_id", "topic", "message"].includes(key))) {
    res.status(400).json({ success: false, error: "Provide a valid artwork, topic and message of at least 10 characters." }); return;
  }
  const config = getSupabasePublicConfig();
  if (!config) { res.status(503).json({ success: false, error: "Enquiry service is not configured." }); return; }
  try {
    const user = await verifySupabaseUser(config, token);
    if (!user || !user.email || !user.email_confirmed_at) {
      res.status(401).json({ success: false, error: "Confirm your email and sign in before sending an enquiry." }); return;
    }
    const artworkCheck = await fetch(config.url + "/rest/v1/artworks?id=eq." + encodeURIComponent(String(artworkId)) + "&status=eq.APPROVED&select=id", {
      headers: { apikey: config.key, Authorization: "Bearer " + token, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!artworkCheck.ok) { res.status(502).json({ success: false, error: "Artwork availability could not be verified." }); return; }
    const visibleWorks = await artworkCheck.json() as unknown[];
    if (!Array.isArray(visibleWorks) || visibleWorks.length === 0) {
      res.status(404).json({ success: false, error: "This artwork is not currently available for enquiry." });
      return;
    }
    const displayName = typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name : user.email.split("@")[0];
    const response = await fetch(config.url + "/rest/v1/enquiries?select=id,status,created_at", {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        sender_user_id: user.id,
        sender_name: displayName.slice(0, 160),
        sender_email: user.email,
        artwork_id: artworkId,
        topic,
        message,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) { res.status(response.status === 403 ? 403 : 502).json({ success: false, error: "Your enquiry could not be saved. Please try again." }); return; }
    const rows = await response.json() as unknown[];
    if (!Array.isArray(rows) || !rows[0]) { res.status(502).json({ success: false, error: "Enquiry save was not confirmed." }); return; }
    res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("enquiry-api", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ success: false, error: "Enquiry service is temporarily unavailable." });
  }
}
