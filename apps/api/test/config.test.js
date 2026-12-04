import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config.js";

test("uses safe local development defaults", () => {
  const config = readConfig({});
  assert.equal(config.port, 4000);
  assert.equal(config.environment, "development");
  assert.deepEqual(config.allowedOrigins, ["http://localhost:3000"]);
});

test("accepts an explicit port and origin allowlist", () => {
  const config = readConfig({ PORT: "4100", CORS_ALLOWED_ORIGINS: "https://example.com, https://admin.example.com" });
  assert.equal(config.port, 4100);
  assert.deepEqual(config.allowedOrigins, ["https://example.com", "https://admin.example.com"]);
});

test("rejects an invalid port", () => {
  assert.throws(() => readConfig({ PORT: "not-a-port" }), /PORT must be an integer/);
});
