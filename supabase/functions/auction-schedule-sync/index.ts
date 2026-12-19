import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

// The Supabase gateway verifies the legacy anon JWT before this handler runs.
// The privileged database credential stays inside Supabase Edge Function secrets.
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405, { success: false, error: "Method not allowed." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    || (Deno.env.get("SUPABASE_SECRET_KEYS")
      ? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default
      : null);

  if (!supabaseUrl || !serviceKey) {
    console.error("auction-schedule-sync: privileged Supabase credentials unavailable");
    return json(503, { success: false, error: "Auction schedule service is unavailable." });
  }

  try {
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await admin.rpc("sync_auction_statuses");
    if (error) {
      console.error("auction-schedule-sync: RPC failed", error.code);
      return json(502, { success: false, error: "Auction schedule could not be refreshed." });
    }
    return json(200, { success: true });
  } catch (error) {
    console.error("auction-schedule-sync: request failed", error instanceof Error ? error.name : "unknown");
    return json(500, { success: false, error: "Auction schedule service is temporarily unavailable." });
  }
});
