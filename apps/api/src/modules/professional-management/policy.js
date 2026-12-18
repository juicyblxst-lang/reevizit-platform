const NGN_MINOR_UNITS = 100;

function assertPositiveKobo(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(label + " must be a positive safe integer number of kobo.");
  }
}

export function calculateProfessionalInstalments(professionalFeeKobo) {
  assertPositiveKobo(professionalFeeKobo, "Professional fee");
  const commencementPayableKobo = Math.floor(professionalFeeKobo / 2);
  const completionPayableKobo = professionalFeeKobo - commencementPayableKobo;
  return Object.freeze({
    currency: "NGN",
    professionalFeeKobo,
    commencementPayableKobo,
    completionPayableKobo,
  });
}

export function canReleaseProfessionalPayout({
  obligationStatus,
  payoutStatus,
  clientFundsSettled,
  workingCapitalApproved = false,
}) {
  if (obligationStatus !== "due") return { allowed: false, reason: "OBLIGATION_NOT_DUE" };
  if (payoutStatus === "confirmed") return { allowed: false, reason: "ALREADY_PAID" };
  if (payoutStatus === "initiated") return { allowed: false, reason: "PAYOUT_ALREADY_IN_PROGRESS" };
  if (!clientFundsSettled && !workingCapitalApproved) {
    return { allowed: false, reason: "CLIENT_FUNDS_NOT_SETTLED" };
  }
  return {
    allowed: true,
    fundingSource: clientFundsSettled ? "CLIENT_SETTLED_FUNDS" : "APPROVED_WORKING_CAPITAL",
  };
}
