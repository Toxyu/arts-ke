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
const PRODUCTION_ORIGINS = new Set(["https://artske.vercel.app", "https://arts-ke.vercel.app"]);
export function header(req: ApiRequest, name: string): string {
  const key = Object.keys(req.headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  const value = key ? req.headers[key] : undefined;
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
export function configuredOrigins(): Set<string> {
  const origins = new Set(PRODUCTION_ORIGINS);
  for (const candidate of [process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate.startsWith("https://") ? candidate : "https://" + candidate);
      if (parsed.protocol === "https:" && parsed.hostname) origins.add(parsed.origin);
    } catch { /* Invalid metadata never broadens the allowlist. */ }
  }
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:5173");
  }
  return origins;
}
export function isAllowedOrigin(origin: string): boolean {
  return configuredOrigins().has(origin);
}
export function applySecurityHeaders(res: ApiResponse, cache = "no-store"): void {
  res.setHeader("Cache-Control", cache);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}
export function enforceOrigin(req: ApiRequest, res: ApiResponse): boolean {
  const origin = header(req, "origin");
  if (!origin) return true;
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ success: false, error: "Request origin not allowed." });
    return false;
  }
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "authorization, apikey, content-type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, OPTIONS");
  res.setHeader("Vary", "Origin");
  return true;
}
export function bearerToken(req: ApiRequest): string | null {
  const value = header(req, "authorization");
  const match = /^Bearer\s+([^\s]+)$/i.exec(value);
  return match?.[1] ?? null;
}
export interface SupabasePublicConfig { url: string; key: string; }
export interface VerifiedSupabaseUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  created_at?: string;
  user_metadata?: Record<string, unknown>;
}
export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const rawUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!rawUrl || !key) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".supabase.co")) return null;
    return { url: parsed.origin, key };
  } catch { return null; }
}
export async function verifySupabaseUser(
  config: SupabasePublicConfig,
  token: string,
): Promise<VerifiedSupabaseUser | null> {
  const response = await fetch(config.url + "/auth/v1/user", {
    headers: { apikey: config.key, Authorization: "Bearer " + token, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const user = await response.json() as VerifiedSupabaseUser;
  return user && typeof user.id === "string" ? user : null;
}
