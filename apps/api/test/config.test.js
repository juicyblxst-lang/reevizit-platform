import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config.js";

const liveEnv = {
  PAYSTACK_MODE: "live",
  PAYSTACK_LIVE_ENABLED: "true",
  PAYSTACK_SECRET_KEY: "sk_live_example",
  PAYSTACK_WEBHOOK_SECRET: "webhook_signing_secret_example",
  PAYSTACK_CALLBACK_URL: "https://reevizit.vercel.app/checkout/confirmation",
  CORS_ALLOWED_ORIGINS: "https://reevizit.vercel.app,https://admin.reevizit.vercel.app",
};

test("uses safe local development defaults", () => {
  const config = readConfig({});
  assert.equal(config.port, 4000);
  assert.equal(config.environment, "development");
  assert.deepEqual(config.allowedOrigins, ["http://localhost:3000"]);
  assert.equal(config.paystackMode, "test");
  assert.equal(config.paystackLiveEnabled, false);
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

test("rejects live mode unless the separate live enable flag is true", () => {
  assert.throws(
    () => readConfig({ PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_example" }),
    /PAYSTACK_LIVE_ENABLED=true/
  );
});

test("accepts live mode only with a live key, explicit enable flag and trusted HTTPS callback", () => {
  const config = readConfig(liveEnv);
  assert.equal(config.paystackMode, "live");
  assert.equal(config.paystackLiveEnabled, true);
  assert.equal(config.paystackCallbackUrl, liveEnv.PAYSTACK_CALLBACK_URL);
});

test("rejects live mode without a live secret", () => {
  assert.throws(
    () => readConfig({ ...liveEnv, PAYSTACK_SECRET_KEY: "" }),
    /requires a valid live secret key/
  );
});

test("rejects live mode without the modern webhook signing secret", () => {
  assert.throws(
    () => readConfig({ ...liveEnv, PAYSTACK_WEBHOOK_SECRET: "" }),
    /requires PAYSTACK_WEBHOOK_SECRET/
  );
});

test("rejects live mode without an HTTPS callback", () => {
  assert.throws(
    () => readConfig({ ...liveEnv, PAYSTACK_CALLBACK_URL: "http://reevizit.vercel.app/checkout/confirmation" }),
    /absolute HTTPS/
  );
});

test("rejects live mode when the callback origin is not allowlisted", () => {
  assert.throws(
    () => readConfig({ ...liveEnv, PAYSTACK_CALLBACK_URL: "https://untrusted.example/checkout/confirmation" }),
    /match CORS_ALLOWED_ORIGINS/
  );
});

test("rejects a live secret in test mode", () => {
  assert.throws(
    () => readConfig({ PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: "sk_live_example" }),
    /does not match PAYSTACK_MODE/
  );
});

test("rejects a test secret in live mode", () => {
  assert.throws(
    () => readConfig({ ...liveEnv, PAYSTACK_SECRET_KEY: "sk_test_example" }),
    /does not match PAYSTACK_MODE/
  );
});

test("rejects unsupported Paystack modes instead of silently defaulting to test", () => {
  assert.throws(() => readConfig({ PAYSTACK_MODE: "sandbox" }), /PAYSTACK_MODE must be either test or live/);
});
