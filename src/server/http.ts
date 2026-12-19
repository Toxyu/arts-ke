declare const process: { env: Record<string, string | undefined> };

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}
export interface ApiResponse {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(payload: unknown): ApiResponse;
}
export const allowedOrigins = new Set([
  "https://artske.vercel.app",
  "https://arts-ke.vercel.app",
]);
export function header(req: ApiRequest, name: string): string {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
export function applySecurityHeaders(res: ApiResponse): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Vary", "Origin");
}
export function enforceOrigin(req: ApiRequest, res: ApiResponse): boolean {
  const origin = header(req, "origin");
  if (!origin) return true; // Native clients/server-to-server; authentication still required.
  const configured = new Set(allowedOrigins);
  for (const candidate of [process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate.startsWith("https://") ? candidate : "https://" + candidate);
      if (parsed.protocol === "https:") configured.add(parsed.origin);
    } catch {
      // Ignore malformed deployment metadata; never broaden to a wildcard.
    }
  }
  if (configured.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "authorization, apikey, content-type");
    res.setHeader("Access-Control-Allow-Methods", "GET, PATCH, OPTIONS");
    res.setHeader("Vary", "Origin");
    return true;
  }
  res.status(403).json({ success: false, error: "Origin not allowed." });
  return false;
}
export function getSupabasePublicConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return { url: parsed.origin, key };
  } catch {
    return null;
  }
}
export function bearerToken(req: ApiRequest): string | null {
  const value = header(req, "authorization");
  const match = /^Bearer\s+([^\s]+)$/i.exec(value);
  return match?.[1] ?? null;
}
