const NGN_MINOR_UNITS = 100;

export function parseNgnKobo(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    throw new TypeError("NGN amounts must be non-negative decimal values with at most two decimal places.");
  }
  const [whole, fraction = ""] = text.split(".");
  const amount = Number(whole) * NGN_MINOR_UNITS + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError("NGN amount exceeds the supported safe integer range.");
  }
  return amount;
}

export function formatNgnKobo(amountKobo) {
  if (!Number.isSafeInteger(amountKobo) || amountKobo < 0) {
    throw new TypeError("Amount must be a non-negative safe integer number of kobo.");
  }
  return (Math.floor(amountKobo / NGN_MINOR_UNITS)).toString() + "." +
    String(amountKobo % NGN_MINOR_UNITS).padStart(2, "0");
}

function assertPositiveKobo(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(label + " must be a positive safe integer number of kobo.");
  }
}

// Integer arithmetic keeps every instalment payable at kobo precision.
// Rounding is deterministic: commitment and additional-upfront are rounded
// to the nearest kobo; the completion balance receives the exact remainder.
export function calculateProjectPaymentSchedule({ projectTotalKobo, commitmentPaidKobo }) {
  assertPositiveKobo(projectTotalKobo, "Project total");
  assertPositiveKobo(commitmentPaidKobo, "Commitment paid");
  const total = BigInt(projectTotalKobo);
  const commitmentDueKobo = Number((total + 5n) / 10n);
  const additionalUpfrontDueKobo = Number((total * 4n + 5n) / 10n);
  const completionDueKobo = projectTotalKobo - commitmentDueKobo - additionalUpfrontDueKobo;
  if (commitmentPaidKobo !== commitmentDueKobo) {
    throw new RangeError("Verified commitment payment must equal the 10% project commitment.");
  }
  if (additionalUpfrontDueKobo <= 0 || completionDueKobo <= 0) {
    throw new RangeError("Project total is too small to produce three positive instalments.");
  }
  return Object.freeze({
    currency: "NGN",
    projectTotalKobo,
    commitmentPaidKobo,
    additionalUpfrontDueKobo,
    completionDueKobo,
    outstandingAfterCommitmentKobo: additionalUpfrontDueKobo + completionDueKobo,
  });
}

export function calculateClientInstalments({ projectTotalKobo, commitmentPaidKobo }) {
  return calculateProjectPaymentSchedule({ projectTotalKobo, commitmentPaidKobo });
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

export function assertExactInstalmentPayment({ requestedKobo, receivedKobo }) {
  if (!Number.isSafeInteger(requestedKobo) || requestedKobo <= 0 ||
      !Number.isSafeInteger(receivedKobo) || receivedKobo <= 0) {
    throw new TypeError("Requested and received amounts must be positive safe integer amounts of kobo.");
  }
  if (receivedKobo < requestedKobo) {
    const error = new Error("Partial payment is not accepted. The exact requested amount is required.");
    error.code = "PAYMENT_UNDERPAYMENT";
    throw error;
  }
  if (receivedKobo > requestedKobo) {
    const error = new Error("Payment exceeds the fixed request amount and requires administrative review.");
    error.code = "PAYMENT_OVERPAYMENT";
    throw error;
  }
  return true;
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
