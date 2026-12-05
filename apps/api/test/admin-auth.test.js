import test from "node:test";
import assert from "node:assert/strict";
import { isAdminUser } from "../src/admin-auth.js";

test("admin authorization trusts only app metadata", () => {
  assert.equal(isAdminUser({ app_metadata: { role: "admin" } }), true);
  assert.equal(isAdminUser({ app_metadata: { roles: ["admin"] } }), true);
  assert.equal(isAdminUser({ app_metadata: { role: "user" }, user_metadata: { role: "admin" } }), false);
  assert.equal(isAdminUser({ user_metadata: { role: "admin" } }), false);
  assert.equal(isAdminUser(null), false);
});
