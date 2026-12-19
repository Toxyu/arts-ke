module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed." }); }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  // The legacy anon key is public by design. Support it as a fallback for
  // projects that have not yet migrated their Vercel variables to publishable keys.
  // Never read or return service-role/secret keys from this endpoint.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey || !/^https:\/\//i.test(url)) return res.status(503).json({ error: "Account services are not configured." });
  return res.status(200).json({ url, anonKey });
};
