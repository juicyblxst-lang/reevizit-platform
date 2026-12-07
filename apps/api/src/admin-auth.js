function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      // Ignore malformed cookie values rather than letting attacker-controlled
      // percent-encoding abort the entire admin request.
      continue;
    }
  }
  return cookies;
}

function cookie(name, value, { secure, maxAge = 60 * 60 * 24 * 30 } = {}) {
  return `${name}=${encodeURIComponent(value)}; Path=/api/v1/admin; HttpOnly; SameSite=${secure ? "None" : "Lax"}; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

export function isAdminUser(user) {
  const metadata = user?.app_metadata;
  if (!metadata || typeof metadata !== "object") return false;
  return metadata.role === "admin" || (Array.isArray(metadata.roles) && metadata.roles.includes("admin"));
}

async function authRequest(config, path, { method = "GET", body, accessToken } = {}) {
  const response = await fetch(`${config.supabaseUrl}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: config.supabaseAnonKey,
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, payload };
}

async function verifiedUser(config, accessToken) {
  const result = await authRequest(config, "user", { accessToken });
  if (!result.ok || !result.payload?.id) return null;
  return result.payload;
}

function setSessionCookies(response, config, session) {
  const secure = config.environment === "production";
  response.setHeader("set-cookie", [
    cookie(config.adminAccessCookie, session.access_token, { secure, maxAge: session.expires_in ?? 3600 }),
    cookie(config.adminRefreshCookie, session.refresh_token, { secure, maxAge: 60 * 60 * 24 * 30 }),
  ]);
}

export function clearSessionCookies(response, config) {
  const secure = config.environment === "production";
  response.setHeader("set-cookie", [
    cookie(config.adminAccessCookie, "", { secure, maxAge: 0 }),
    cookie(config.adminRefreshCookie, "", { secure, maxAge: 0 }),
  ]);
}

export async function createAdminSession(request, response, config, readJson) {
  const input = await readJson(request);
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 256) {
    clearSessionCookies(response, config);
    return { status: 422, body: { error: { code: "INVALID_CREDENTIALS", message: "Enter a valid email and password." } } };
  }

  const result = await authRequest(config, "token?grant_type=password", { method: "POST", body: { email, password } });
  if (!result.ok || !result.payload?.access_token || !result.payload?.refresh_token) {
    clearSessionCookies(response, config);
    return { status: 401, body: { error: { code: "SIGN_IN_FAILED", message: "Email or password is incorrect." } } };
  }

  const user = await verifiedUser(config, result.payload.access_token);
  if (!isAdminUser(user)) {
    await authRequest(config, "logout?scope=local", { method: "POST", accessToken: result.payload.access_token }).catch(() => null);
    clearSessionCookies(response, config);
    return { status: 403, body: { error: { code: "ADMIN_ACCESS_REQUIRED", message: "This account is not authorized for Reevizit administration." } } };
  }

  setSessionCookies(response, config, result.payload);
  return { status: 200, body: { user: { id: user.id, email: user.email } } };
}

export async function requireAdmin(request, response, config) {
  const cookies = parseCookies(request.headers.cookie);
  const accessToken = cookies[config.adminAccessCookie];
  const refreshToken = cookies[config.adminRefreshCookie];
  if (!accessToken && !refreshToken) return null;

  if (accessToken) {
    const user = await verifiedUser(config, accessToken);
    if (isAdminUser(user)) return { id: user.id, email: user.email };
  }

  if (!refreshToken) {
    clearSessionCookies(response, config);
    return null;
  }

  const refreshed = await authRequest(config, "token?grant_type=refresh_token", { method: "POST", body: { refresh_token: refreshToken } });
  if (!refreshed.ok || !refreshed.payload?.access_token || !refreshed.payload?.refresh_token) {
    clearSessionCookies(response, config);
    return null;
  }

  const user = await verifiedUser(config, refreshed.payload.access_token);
  if (!isAdminUser(user)) {
    clearSessionCookies(response, config);
    return null;
  }

  setSessionCookies(response, config, refreshed.payload);
  return { id: user.id, email: user.email };
}

export async function endAdminSession(request, response, config) {
  const accessToken = parseCookies(request.headers.cookie)[config.adminAccessCookie];
  if (accessToken) {
    await authRequest(config, "logout?scope=local", { method: "POST", accessToken }).catch(() => null);
  }
  clearSessionCookies(response, config);
  return { status: 200, body: { signedOut: true } };
}
