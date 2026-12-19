const EMAIL_RE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
const ALLOWED_ROLES = new Set([
  "Artist / creator",
  "Collector / buyer",
  "Interested in auctions",
  "Gallery / organisation",
]);

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed." });
  }

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = typeof body.role === "string" ? body.role.trim() : "";
    const portfolio = typeof body.portfolio_url === "string" ? body.portfolio_url.trim() : "";

    if (name.length < 2 || name.length > 160) {
      return res.status(400).json({ success: false, error: "Enter your name (2–160 characters)." });
    }
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return res.status(400).json({ success: false, error: "Enter a valid email address." });
    }
    if (!ALLOWED_ROLES.has(role)) {
      return res.status(400).json({ success: false, error: "Choose a valid interest category." });
    }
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
    const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) {
      console.error("artist-interest: Supabase environment is not configured");
      return res.status(503).json({ success: false, error: "Submission service is temporarily unavailable. Please try again later." });
    }

    const insertResponse = await fetch(new URL("/rest/v1/artist_interests", supabaseUrl), {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ name, email, role, portfolio_url: portfolio || null }),
    });
    if (!insertResponse.ok) {
      const detail = await insertResponse.text();
      console.error("artist-interest: Supabase insert failed", insertResponse.status, detail);
      return res.status(502).json({ success: false, error: "We couldn't save your interest right now. Please try again." });
    }

    // Email is a notification, not the source of truth. A successful database
    // insert remains successful even if the notification provider is unavailable.
    const resendKey = process.env.RESEND_API_KEY;
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (resendKey && adminEmail) {
      const from = process.env.RESEND_FROM_EMAIL || "ARTS KE <onboarding@resend.dev>";
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: [adminEmail],
          subject: "New ARTS KE interest submission",
          text: [
            "A new interest submission was saved to Supabase.",
            `Name: ${name}`,
            `Email: ${email}`,
            `Role: ${role}`,
            `Portfolio: ${portfolio || "Not provided"}`,
          ].join("\\n"),
        }),
      });
      if (!emailResponse.ok) {
        console.error("artist-interest: Resend notification failed", emailResponse.status, await emailResponse.text());
      }
    } else {
      console.warn("artist-interest: submission saved; email notification is not configured (RESEND_API_KEY / ADMIN_NOTIFICATION_EMAIL)");
    }

    return res.status(200).json({ success: true, message: "Thanks, we'll be in touch." });
  } catch (error) {
    console.error("artist-interest: unexpected error", error);
    return res.status(500).json({ success: false, error: "An unexpected error occurred. Please try again." });
  }
};
