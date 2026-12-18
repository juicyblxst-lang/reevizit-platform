// Shared Supabase REST gateway. Domain modules receive these functions through dependency injection.
export function createSupabaseGateway(config) {
  function supabaseHeaders() {
    return {
      apikey: config.supabaseServiceRoleKey,
      authorization: `Bearer ${config.supabaseServiceRoleKey}`,
      "content-type": "application/json",
    };
  }

  async function databaseGet(path, extraHeaders = {}) {
    const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
      headers: { ...supabaseHeaders(), ...extraHeaders },
      cache: "no-store",
    });
    if (!result.ok) throw new Error("Database request failed.");
    return { data: await result.json(), contentRange: result.headers.get("content-range") };
  }

  async function databaseWrite(path, method, body) {
    const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
      method,
      headers: { ...supabaseHeaders(), prefer: "return=representation" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const payload = await result.json().catch(() => []);
    if (!result.ok) throw new Error("Database write failed.");
    return payload;
  }

  async function databaseUpsert(path, conflictColumn, body) {
    const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}?on_conflict=${encodeURIComponent(conflictColumn)}`, {
      method: "POST",
      headers: { ...supabaseHeaders(), prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const payload = await result.json().catch(() => []);
    if (!result.ok) throw new Error("Database upsert failed.");
    return payload;
  }

  async function writeAudit(actorUserId, action, entityType, entityId, metadata = {}) {
    await databaseWrite("reevizit_audit_log", "POST", {
      actor_user_id: actorUserId, action, entity_type: entityType, entity_id: entityId, metadata,
    });
  }

  return { supabaseHeaders, databaseGet, databaseWrite, databaseUpsert, writeAudit };
}
