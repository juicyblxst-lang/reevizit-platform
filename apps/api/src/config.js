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
  });
}
