import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyPaystackSignature(rawBody, headers, options = {}) {
  if (!Buffer.isBuffer(rawBody)) return false;
  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
  const webhookSecret = options.webhookSecret ?? "";
  const secretKey = options.secretKey ?? "";
  const modern = headers?.["paystack-signature"];
  if (typeof modern === "string" && webhookSecret) {
    const parts = modern.split(",").map((part) => part.trim());
    const timestamp = Number(parts.find((part) => part.startsWith("t="))?.slice(2));
    if (!Number.isInteger(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return false;
    const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3).split(":").at(-1));
    const expected = createHmac("sha512", webhookSecret).update(String(timestamp)).update(".").update(rawBody).digest();
    return signatures.some((value) => {
      if (!/^[a-f0-9]{128}$/.test(value)) return false;
      return timingSafeEqual(expected, Buffer.from(value, "hex"));
    });
  }
  const legacy = headers?.["x-paystack-signature"];
  if (typeof legacy !== "string" || !secretKey || !/^[a-f0-9]{128}$/.test(legacy)) return false;
  const expected = createHmac("sha512", secretKey).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(legacy, "hex"));
}

export function parsePaystackChargeEvent(event) {
  if (!event || typeof event !== "object" || !["charge.success", "charge.failed"].includes(event.event)) return null;
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const transactionId = data.id == null ? "" : String(data.id);
  if (!transactionId || !/^[A-Za-z0-9._=-]{1,200}$/.test(String(data.reference ?? ""))) return null;
  const amountKobo = Number(data.amount);
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0 || data.currency !== "NGN") return null;
  return Object.freeze({
    eventId: event.event + ":" + transactionId,
    eventType: event.event,
    reference: data.reference,
    transactionId,
    amount: amountKobo / 100,
    currency: data.currency,
    receivedAt: data.paid_at ?? data.paidAt ?? data.transaction_date ?? null,
    success: event.event === "charge.success" && data.status === "success",
  });
}
