// Backward-compatible entrypoint. Implementation lives in the Project Finance domain.
export {
  parseNgnKobo,
  formatNgnKobo,
  calculateProjectPaymentSchedule,
  calculateClientInstalments,
  assertExactInstalmentPayment,
} from "./modules/project-finance/policy.js";
export {
  calculateProfessionalInstalments,
  canReleaseProfessionalPayout,
} from "./modules/professional-management/policy.js";
