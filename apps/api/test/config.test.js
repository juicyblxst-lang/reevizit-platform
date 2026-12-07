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

test("defaults Paystack to test mode and accepts a test secret only in test mode", () => {
  const config = readConfig({ PAYSTACK_SECRET_KEY: "sk_test_example" });
  assert.equal(config.paystackMode, "test");
  assert.equal(config.paystackSecretKey, "sk_test_example");
});

test("accepts a live secret only when live mode is explicitly selected", () => {
  const config = readConfig({ PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_example" });
  assert.equal(config.paystackMode, "live");
});

test("rejects a live secret in test mode", () => {
  assert.throws(
    () => readConfig({ PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: "sk_live_example" }),
    /does not match PAYSTACK_MODE/
  );
});

test("rejects a test secret in live mode", () => {
  assert.throws(
    () => readConfig({ PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_test_example" }),
    /does not match PAYSTACK_MODE/
  );
});

test("rejects unsupported Paystack modes instead of silently defaulting to test", () => {
  assert.throws(() => readConfig({ PAYSTACK_MODE: "sandbox" }), /PAYSTACK_MODE must be either test or live/);
});
