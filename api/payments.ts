import { ApiRequest, ApiResponse, applySecurityHeaders } from "../src/server/http.js";
const PROVIDERS = {
  MPESA: { label: "M-Pesa", required: ["MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET", "MPESA_SHORTCODE", "MPESA_PASSKEY", "MPESA_CALLBACK_TOKEN"] },
  CARD: { label: "Visa / Mastercard", required: ["CARD_PROVIDER_SECRET_KEY", "CARD_PROVIDER_WEBHOOK_SECRET"] },
  PAYPAL: { label: "PayPal", required: ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID"] },
  CRYPTO: { label: "Crypto", required: ["CRYPTO_PROVIDER_API_KEY", "CRYPTO_PROVIDER_IPN_SECRET"] },
} as const;
export default function handler(req: ApiRequest, res: ApiResponse): void {
  applySecurityHeaders(res);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET"); res.status(405).json({ success: false, error: "Method not allowed." }); return;
  }
  const providers = Object.fromEntries(Object.entries(PROVIDERS).map(([key, config]) => [
    key, {
      label: config.label,
      available: false,
      status: "ONBOARDING_REQUIRED",
      missing_configuration_count: config.required.filter((name) => !process.env[name]).length,
    },
  ]));
  res.status(200).json({
    success: true, checkout_enabled: false, mode: "PROVIDER_ONBOARDING",
    message: "Payment providers are not activated. No payment can be initiated or accepted.",
    providers,
  });
}
