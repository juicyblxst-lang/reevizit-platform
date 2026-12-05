export function readConfig(env = process.env) {
  const rawPort = env.PORT ?? "4000";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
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
    paystackSecretKey: env.PAYSTACK_SECRET_KEY ?? "",
    paystackWebhookSecret: env.PAYSTACK_WEBHOOK_SECRET ?? "",
    paystackCallbackUrl: env.PAYSTACK_CALLBACK_URL ?? "",
    paystackMode: env.PAYSTACK_MODE === "live" ? "live" : "test",
    adminAccessCookie: "reevizit_admin_access",
    adminRefreshCookie: "reevizit_admin_refresh",
  });
}

export function isSupabaseConfigured(config) {
  // Server-side database access uses the service-role key; the publishable/anon key is not required here.
  return Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);
}
