import {
  ApiRequest, ApiResponse, applySecurityHeaders, bearerToken, enforceOrigin,
  getSupabasePublicConfig, verifySupabaseUser,
} from "../../src/server/http.js";

const FIELDS = "user_id,artist_name,biography,disciplines,portfolio_url,verification_status,created_at";
const DISCIPLINES = new Set(["Painting", "Sculpture", "Photography", "Craft", "Digital art", "Mixed media", "Illustration", "Textile", "Ceramics"]);

function validBody(input: unknown): { artist_name: string; biography: string | null; disciplines: string[]; portfolio_url: string | null } | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some((key) => !["artist_name", "biography", "disciplines", "portfolio_url"].includes(key))) return null;
  if (typeof body.artist_name !== "string" || body.artist_name.trim().length < 2 || body.artist_name.trim().length > 120) return null;
  const biography = body.biography == null ? null : String(body.biography).trim();
  if (biography && biography.length > 3000) return null;
  if (!Array.isArray(body.disciplines) || body.disciplines.length < 1 || body.disciplines.length > 8 ||
      !body.disciplines.every((item) => typeof item === "string" && DISCIPLINES.has(item))) return null;
  let portfolio_url: string | null = null;
  if (body.portfolio_url != null && String(body.portfolio_url).trim()) {
    try {
      const url = new URL(String(body.portfolio_url));
      if (url.protocol !== "https:" || url.username || url.password) return null;
      portfolio_url = url.toString();
    } catch { return null; }
  }
  return { artist_name: body.artist_name.trim(), biography: biography || null, disciplines: [...new Set(body.disciplines as string[])], portfolio_url };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceOrigin(req, res)) return;
  if (req.method === "OPTIONS") { res.status(200).json({ success: true }); return; }
  if (req.method !== "GET" && req.method !== "PUT") {
    res.setHeader("Allow", "GET, PUT, OPTIONS");
    res.status(405).json({ success: false, error: "Method not allowed." });
    return;
  }
  const token = bearerToken(req);
  if (!token) { res.status(401).json({ success: false, error: "Sign in to manage your artist profile." }); return; }
  const config = getSupabasePublicConfig();
  if (!config) { res.status(503).json({ success: false, error: "Artist services are not configured." }); return; }
  try {
    const user = await verifySupabaseUser(config, token);
    if (!user) { res.status(401).json({ success: false, error: "Your session is invalid or expired." }); return; }
    if (req.method === "PUT" && !user.email_confirmed_at) {
      res.status(403).json({ success: false, error: "Confirm your email before creating an artist profile." });
      return;
    }
    const url = config.url + "/rest/v1/artist_profiles?user_id=eq." + encodeURIComponent(user.id) + "&select=" + FIELDS;
    if (req.method === "GET") {
      const response = await fetch(url, { headers: { apikey: config.key, Authorization: "Bearer " + token, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (!response.ok) { res.status(502).json({ success: false, error: "Artist profile could not be loaded." }); return; }
      const rows = await response.json() as unknown[];
      res.status(200).json({ success: true, data: Array.isArray(rows) ? rows[0] ?? null : null });
      return;
    }
    const patch = validBody(req.body);
    if (!patch) { res.status(400).json({ success: false, error: "Check the artist name, disciplines, biography and HTTPS portfolio URL." }); return; }
    const response = await fetch(config.url + "/rest/v1/artist_profiles?on_conflict=user_id&select=" + FIELDS, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({ user_id: user.id, ...patch }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) { res.status(response.status === 403 ? 403 : 502).json({ success: false, error: "Artist profile could not be saved under your account permissions." }); return; }
    const rows = await response.json() as unknown[];
    if (!Array.isArray(rows) || !rows[0]) { res.status(502).json({ success: false, error: "Artist profile save was not confirmed." }); return; }
    res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("artist-profile", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ success: false, error: "Artist profile service is temporarily unavailable." });
  }
}
