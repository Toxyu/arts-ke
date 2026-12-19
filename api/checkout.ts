import { ApiRequest, ApiResponse, applySecurityHeaders } from "../src/server/http.js";
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST"); res.status(405).json({ success: false, error: "Method not allowed." }); return;
  }
  res.status(503).json({
    success: false,
    code: "CHECKOUT_NOT_ACTIVATED",
    error: "Checkout is not activated yet. Contact ARTS KE to arrange a purchase.",
    payment_status: "NOT_STARTED",
  });
}
