import {
  ApiRequest, ApiResponse, applySecurityHeaders, bearerToken,
  enforceOrigin, getSupabasePublicConfig,
} from "../../src/server/http.js";

type ProfilePatch = { display_name?: string; phone?: string | null; country_code?: string };
const PROFILE_FIELDS = "id,display_name,phone,country_code,created_at,updated_at";

function validPatch(input: unknown): ProfilePatch | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  const allowed = new Set(["display_name", "phone", "country_code"]);
  if (Object.keys(body).length === 0 || Object.keys(body).some((key) => !allowed.has(key))) return null;
  const patch: ProfilePatch = {};
  if ("display_name" in body) {
    if (typeof body.display_name !== "string" || body.display_name.trim().length < 2 || body.display_name.trim().length > 100) return null;
    patch.display_name = body.display_name.trim();
  }
  if ("phone" in body) {
    if (body.phone !== null && (typeof body.phone !== "string" || !/^\+?[0-9 ()-]{7,30}$/.test(body.phone.trim()))) return null;
    patch.phone = typeof body.phone === "string" ? body.phone.trim() || null : null;
  }
  if ("country_code" in body) {
    if (typeof body.country_code !== "string" || !/^[A-Z]{2}$/.test(body.country_code)) return null;
    patch.country_code = body.country_code;
  }
  return patch;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceOrigin(req, res)) return;
  if (req.method === "OPTIONS") { res.status(200).json({ success: true }); return; }
  if (req.method !== "GET" && req.method !== "PATCH") {
    res.setHeader("Allow", "GET, PATCH, OPTIONS");
    res.status(405).json({ success: false, error: "Method not allowed." });
    return;
  }
  const token = bearerToken(req);
  if (!token) { res.status(401).json({ success: false, error: "Sign in to access your profile." }); return; }
  const patch = req.method === "PATCH" ? validPatch(req.body) : null;
  if (req.method === "PATCH" && !patch) {
    res.status(400).json({ success: false, error: "Invalid profile fields." });
    return;
  }
  const config = getSupabasePublicConfig();
  if (!config) { res.status(503).json({ success: false, error: "Profile service is not configured." }); return; }
  try {
    const authResponse = await fetch(config.url + "/auth/v1/user", {
      headers: { apikey: config.key, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(8000),
    });
    if (!authResponse.ok) {
      res.status(authResponse.status === 401 ? 401 : 502).json({ success: false, error: authResponse.status === 401 ? "Your session is invalid or expired." : "Authentication service unavailable." });
      return;
    }
    const user = await authResponse.json() as { id?: string };
    if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) {
      res.status(401).json({ success: false, error: "Unable to verify your account." });
      return;
    }
    let method = "GET";
    let query = "?id=eq." + encodeURIComponent(user.id) + "&select=" + PROFILE_FIELDS;
    let body: string | undefined;
    if (req.method === "PATCH" && patch) {
      method = "PATCH";
      body = JSON.stringify({ ...patch, updated_at: new Date().toISOString() });
    }
    const profileResponse = await fetch(config.url + "/rest/v1/profiles" + query, {
      method,
      headers: {
        apikey: config.key,
        Authorization: "Bearer " + token,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json", Prefer: "return=representation" } : {}),
      },
      ...(body ? { body } : {}),
      signal: AbortSignal.timeout(8000),
    });
    if (!profileResponse.ok) {
      const status = profileResponse.status;
      res.status(status === 403 ? 403 : 502).json({ success: false, error: status === 403 ? "You are not permitted to update this profile." : "Profile service temporarily unavailable." });
      return;
    }
    const rows = await profileResponse.json() as unknown[];
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(404).json({ success: false, error: "Profile not found. Complete account setup first." });
      return;
    }
    res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("profile-api", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ success: false, error: "Profile service temporarily unavailable." });
  }
}
