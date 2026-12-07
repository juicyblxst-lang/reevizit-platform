export function readConfig(env = process.env) {
  const rawPort = env.PORT ?? "4000";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  const paystackMode = env.PAYSTACK_MODE ?? "test";
  if (!["test", "live"].includes(paystackMode)) {
    throw new Error("PAYSTACK_MODE must be either test or live.");
  }
  const paystackSecretKey = env.PAYSTACK_SECRET_KEY ?? "";
  if (paystackSecretKey) {
    const expectedPrefix = paystackMode === "test" ? "sk_test_" : "sk_live_";
    if (!paystackSecretKey.startsWith(expectedPrefix)) {
      throw new Error("PAYSTACK_SECRET_KEY does not match PAYSTACK_MODE.");
    }
  }

  return Object.freeze({
    appName: "Reevizit API",
    environment: env.NODE_ENV ?? "development",
    port,
    allowedOrigins: (env.CORS_ALLOWED_ORIGINS ?? "http://localhost:3000")
      .split(",").map((origin) => origin.trim()).filter(Boolean),
    supabaseUrl: (env.SUPABASE_URL ?? "").replace(/\/$/, ""),
    supabaseAnonKey: env.SUPABASE_ANON_KEY ?? "",
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    paystackSecretKey,
    paystackWebhookSecret: env.PAYSTACK_WEBHOOK_SECRET ?? "",
    paystackCallbackUrl: env.PAYSTACK_CALLBACK_URL ?? "",
    paystackMode,
    adminAccessCookie: "reevizit_admin_access",
    adminRefreshCookie: "reevizit_admin_refresh",
  });
}

export function isSupabaseConfigured(config) {
  // Server-side database access uses the service-role key; the publishable/anon key is not required here.
  return Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);
}
