import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyPaystackSignature(rawBody, headers, options = {}) {
  if (!Buffer.isBuffer(rawBody)) return false;
  const webhookSecret = options.webhookSecret ?? "";
  const modern = headers?.["paystack-signature"];
  if (typeof modern === "string" && webhookSecret) {
    let timestamp = null;
    const signatures = [];
    for (const part of modern.split(",")) {
      const separator = part.indexOf("=");
      if (separator < 0) continue;
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      if (key === "t") {
        if (timestamp !== null || !/^[0-9]+$/.test(value)) return false;
        timestamp = Number(value);
      } else if (key === "v1") {
        const colon = value.indexOf(":");
        if (colon > 0) signatures.push(value.slice(colon + 1));
      }
    }
    const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
    if (timestamp === null || !Number.isSafeInteger(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return false;
    const expected = createHmac("sha512", webhookSecret).update(String(timestamp) + ".").update(rawBody).digest();
    return signatures.some((value) => {
      if (!/^[a-f0-9]{128}$/.test(value)) return false;
      return timingSafeEqual(expected, Buffer.from(value, "hex"));
    });
  }
  if (options.requireModern === true) return false;
  const signature = headers?.["x-paystack-signature"];
  const secretKey = options.secretKey ?? "";
  if (typeof signature !== "string" || !secretKey || !/^[a-f0-9]{128}$/.test(signature)) return false;
  const expected = createHmac("sha512", secretKey).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export function classifyPaystackTransactionStatus(status) {
  if (status === "success") return "success";
  if (status === "failed" || status === "abandoned") return "failed";
  if (["ongoing", "pending", "processing", "queued"].includes(status)) return "pending";
  if (status === "reversed") return "reversed";
  return "unknown";
}

export function parsePaystackChargeEvent(event) {
  if (!event || typeof event !== "object" || !["charge.success", "charge.failed"].includes(event.event)) return null;
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const transactionId = data.id == null ? "" : String(data.id);
  if (!transactionId || !/^[A-Za-z0-9._=-]{1,200}$/.test(String(data.reference ?? "")) ||
    !["test", "live"].includes(data.domain)) return null;
  const amountKobo = Number(data.amount);
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0 || data.currency !== "NGN") return null;
  return Object.freeze({
    eventId: event.event + ":" + transactionId,
    eventType: event.event,
    reference: data.reference,
    domain: data.domain,
    transactionId,
    amount: amountKobo / 100,
    currency: data.currency,
    receivedAt: data.paid_at ?? data.paidAt ?? data.transaction_date ?? null,
    success: event.event === "charge.success" && data.status === "success",
  });
}
