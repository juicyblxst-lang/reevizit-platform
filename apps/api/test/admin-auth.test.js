import test from "node:test";
import assert from "node:assert/strict";
import { isAdminUser, requireAdmin } from "../src/admin-auth.js";

test("admin authorization trusts only app metadata", () => {
  assert.equal(isAdminUser({ app_metadata: { role: "admin" } }), true);
  assert.equal(isAdminUser({ app_metadata: { roles: ["admin"] } }), true);
  assert.equal(isAdminUser({ app_metadata: { role: "user" }, user_metadata: { role: "admin" } }), false);
  assert.equal(isAdminUser({ user_metadata: { role: "admin" } }), false);
  assert.equal(isAdminUser(null), false);
});

test("malformed percent-encoded cookies do not crash admin session parsing", async () => {
  const response = { setHeader() {} };
  const result = await requireAdmin(
    { headers: { cookie: "reevizit_admin_access=%E0%A4%A; other=value" } },
    response,
    { adminAccessCookie: "reevizit_admin_access", adminRefreshCookie: "reevizit_admin_refresh" }
  );
  assert.equal(result, null);
});
