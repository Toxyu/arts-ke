const crypto = require("node:crypto");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = new Set([
  "Artist / creator",
  "Collector / buyer",
  "Interested in auctions",
  "Gallery / organisation",
]);

function allowedOrigin(origin) {
  if (!origin) return false;
  let parsed;
  try { parsed = new URL(origin); } catch { return false; }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return false;
  const allowed = new Set();
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try { allowed.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).origin); } catch {}
  }
  if (process.env.VERCEL_URL) allowed.add("https://" + process.env.VERCEL_URL);
  if (process.env.NODE_ENV !== "production") allowed.add("http://localhost:3000");
  return allowed.has(parsed.origin);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed." });
  }
  if (!allowedOrigin(req.headers.origin)) {
    return res.status(403).json({ success: false, error: "Request origin not allowed." });
  }
  if (!String(req.headers["content-type"] || "").toLowerCase().includes("application/json")) {
    return res.status(415).json({ success: false, error: "Content-Type must be application/json." });
  }
  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > 8192) {
    return res.status(413).json({ success: false, error: "Submission is too large." });
  }

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    if (typeof body.website === "string" && body.website.trim()) {
      return res.status(200).json({ success: true, message: "Thanks, we'll be in touch." });
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = typeof body.role === "string" ? body.role.trim() : "";
    const portfolio = typeof body.portfolio_url === "string" ? body.portfolio_url.trim() : "";

    if (name.length < 2 || name.length > 160) return res.status(400).json({ success: false, error: "Enter your name (2–160 characters)." });
    if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ success: false, error: "Enter a valid email address." });
    if (!ALLOWED_ROLES.has(role)) return res.status(400).json({ success: false, error: "Choose a valid interest category." });
    if (portfolio) {
      if (portfolio.length > 2048) return res.status(400).json({ success: false, error: "Portfolio URL is too long." });
      try {
        const parsed = new URL(portfolio);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("protocol");
      } catch {
        return res.status(400).json({ success: false, error: "Enter a valid portfolio URL beginning with https://." });
      }
    }

    const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      console.error("artist-interest: server-side Supabase credentials are not configured");
      return res.status(503).json({ success: false, error: "Submission service is temporarily unavailable. Please try again later." });
    }

    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    const ipHash = crypto.createHmac("sha256", serviceKey).update(forwarded || "unknown").digest("hex");
    const rateResponse = await fetch(new URL("/rest/v1/rpc/consume_artist_interest_rate_limit", supabaseUrl), {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_ip_hash: ipHash }),
    });
    if (!rateResponse.ok) {
      console.error("artist-interest: rate-limit check failed", rateResponse.status, await rateResponse.text());
      return res.status(503).json({ success: false, error: "Submission service is temporarily unavailable. Please try again later." });
    }
    const permitted = await rateResponse.json();
    if (permitted !== true) return res.status(429).json({ success: false, error: "Too many submissions. Please try again later." });

    const insertResponse = await fetch(new URL("/rest/v1/artist_interests", supabaseUrl), {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ name, email, role, portfolio_url: portfolio || null }),
    });
    if (!insertResponse.ok) {
      console.error("artist-interest: Supabase insert failed", insertResponse.status, await insertResponse.text());
      return res.status(502).json({ success: false, error: "We couldn't save your interest right now. Please try again." });
    }

    const resendKey = process.env.RESEND_API_KEY;
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    const from = process.env.RESEND_FROM_EMAIL;
    if (resendKey && adminEmail && from) {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from, to: [adminEmail], subject: "New ARTS KE artist interest",
          text: ["A new interest submission was saved to ARTS KE.", `Name: ${name}`, `Email: ${email}`, `Role: ${role}`, `Portfolio: ${portfolio || "Not provided"}`].join("\n"),
        }),
      });
      if (!emailResponse.ok) console.error("artist-interest: Resend notification failed", emailResponse.status, await emailResponse.text());
    } else {
      console.warn("artist-interest: database submission saved; email notification configuration is incomplete");
    }

    return res.status(200).json({ success: true, message: "Thanks, we'll be in touch." });
  } catch (error) {
    console.error("artist-interest: unexpected error", error);
    return res.status(500).json({ success: false, error: "An unexpected error occurred. Please try again." });
  }
};
