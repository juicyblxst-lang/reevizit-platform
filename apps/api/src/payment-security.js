import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyPaystackSignature(rawBody, headers, options = {}) {
  if (!Buffer.isBuffer(rawBody)) return false;
  const signature = headers?.["x-paystack-signature"];
  const secretKey = options.secretKey ?? "";
  if (typeof signature !== "string" || !secretKey || !/^[a-f0-9]{128}$/.test(signature)) return false;
  const expected = createHmac("sha512", secretKey).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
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
