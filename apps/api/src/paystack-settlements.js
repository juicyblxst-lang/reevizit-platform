// Backward-compatible entrypoint. Implementation lives in the Financial Operations domain.
export {
  buildSettlementIndexes,
  reconcilePaystackSettlement,
} from "./modules/financial-operations/settlements.js";
