// Backward-compatible entrypoint. Implementation lives in the Financial Operations domain.
export {
  verifyPaystackSignature,
  parsePaystackChargeEvent,
  classifyPaystackTransactionStatus,
} from "./modules/financial-operations/payment-security.js";
