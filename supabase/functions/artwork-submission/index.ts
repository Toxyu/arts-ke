import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set(["https://artske.vercel.app", "https://arts-ke.vercel.app"]);
const json = (status: number, data: unknown, origin?: string | null) => {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
};

function validate(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const paths = body.image_paths;
  if (title.length < 2 || title.length > 160 || category.length < 2 || category.length > 80) return null;
  if (!Array.isArray(paths) || paths.length < 1 || paths.length > 10) return null;
  if (!paths.every((path) => typeof path === "string" && path.length <= 500 && !path.includes("..") && !path.startsWith("/") && /^[0-9a-f-]{36}\/[A-Za-z0-9._/-]+$/i.test(path))) return null;
  const description = body.description == null ? null : String(body.description).trim();
  const medium = body.medium == null ? null : String(body.medium).trim();
  const dimensions = body.dimensions == null ? null : String(body.dimensions).trim();
  const year = body.year_created == null ? null : Number(body.year_created);
  const price = body.price_kes == null || body.price_kes === "" ? null : Number(body.price_kes);
  if (description && description.length > 5000) return null;
  if (medium && medium.length > 120) return null;
  if (dimensions && dimensions.length > 120) return null;
  if (year !== null && (!Number.isInteger(year) || year < 1000 || year > new Date().getUTCFullYear())) return null;
  if (price !== null && (!Number.isSafeInteger(price) || price < 0)) return null;
  const currency = body.currency === "USD" ? "USD" : body.currency === "EUR" ? "EUR" : body.currency === "KES" || body.currency == null ? "KES" : null;
  if (!currency) return null;
  if (body.ownership_declaration !== true) return null;
  return {
    title, category, description, medium, dimensions, year_created: year,
    price_kes: price, currency, image_paths: paths,
    ownership_declaration: true,
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (!origin || !allowedOrigins.has(origin)) return json(403, { error: "Origin not allowed." });
    return new Response(null, { status: 204, headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    }});
  }
  if (origin && !allowedOrigins.has(origin)) return json(403, { error: "Origin not allowed." });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." }, origin);
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token === req.headers.get("authorization")) return json(401, { error: "Sign in to submit artwork." }, origin);
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !anonKey) return json(503, { error: "Artwork submission is not configured." }, origin);
  try {
    const client = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user) return json(401, { error: "Your session is invalid or expired." }, origin);
    const artwork = validate(await req.json().catch(() => null));
    if (!artwork) return json(400, { error: "Check artwork details, image paths and ownership declaration." }, origin);
    const userId = auth.user.id;
    const paths = artwork.image_paths as string[];
    if (!paths.every((path) => path.startsWith(userId + "/"))) {
      return json(403, { error: "Artwork images must belong to your account." }, origin);
    }
    const { data: artist, error: artistError } = await client
      .from("artist_profiles").select("user_id").eq("user_id", userId).maybeSingle();
    if (artistError || !artist) return json(403, { error: "Create your artist profile before submitting artwork." }, origin);

    const { data: draft, error: insertError } = await client.from("artworks").insert({
      ...artwork,
      artist_user_id: userId,
      status: "DRAFT",
      reviewed_at: null,
      reviewed_by: null,
    }).select("id").single();
    if (insertError || !draft) {
      console.error("artwork-submission insert failed", insertError?.code || "unknown");
      return json(400, { error: "Artwork could not be saved. Check your details and try again." }, origin);
    }
    const { data: submitted, error: submitError } = await client.from("artworks")
      .update({ status: "SUBMITTED", submitted_at: new Date().toISOString() })
      .eq("id", draft.id).eq("artist_user_id", userId)
      .select("id,status,submitted_at").single();
    if (submitError || !submitted) {
      console.error("artwork-submission status update failed", submitError?.code || "unknown");
      return json(202, { success: true, data: { id: draft.id, status: "DRAFT" }, message: "Your draft was saved. Please retry submission from your account." }, origin);
    }
    return json(201, { success: true, data: submitted }, origin);
  } catch (error) {
    console.error("artwork-submission unexpected failure", error instanceof Error ? error.name : "unknown");
    return json(500, { error: "Artwork submission is temporarily unavailable." }, origin);
  }
});
