import { ApiRequest, ApiResponse, applySecurityHeaders, getSupabasePublicConfig } from "../src/server/http.js";

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ status: "method_not_allowed" });
    return;
  }
  const config = getSupabasePublicConfig();
  if (!config) {
    res.status(503).json({
      status: "degraded",
      services: { api: "ok", supabase_configuration: "missing" },
      timestamp: new Date().toISOString(),
    });
    return;
  }
  try {
    const check = await fetch(config.url + "/auth/v1/health", {
      headers: { apikey: config.key },
      signal: AbortSignal.timeout(5000),
    });
    res.status(check.ok ? 200 : 503).json({
      status: check.ok ? "ok" : "degraded",
      services: { api: "ok", supabase_auth: check.ok ? "reachable" : "unavailable" },
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "degraded",
      services: { api: "ok", supabase_auth: "unreachable" },
      timestamp: new Date().toISOString(),
    });
  }
}
