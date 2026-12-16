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

function assertEvenKobo(totalKobo, label) {
  if (!Number.isSafeInteger(totalKobo) || totalKobo <= 0) {
    throw new TypeError(label + " must be a positive safe integer number of kobo.");
  }
  if (totalKobo % 2 !== 0) {
    throw new RangeError(label + " cannot be split into two exactly equal 50% instalments at kobo precision.");
  }
}

export function calculateClientInstalments({ projectTotalKobo, approvedCommitmentCreditKobo = 0 }) {
  assertEvenKobo(projectTotalKobo, "Project total");
  if (!Number.isSafeInteger(approvedCommitmentCreditKobo) ||
      approvedCommitmentCreditKobo < 0 ||
      approvedCommitmentCreditKobo > projectTotalKobo) {
    throw new RangeError("Approved commitment credit must be between zero and the project total.");
  }

  // The existing commitment payment counts toward the client's first 50% funding
  // requirement. It is a credit, not a second cash collection.
  const commencementTargetKobo = projectTotalKobo / 2;
  const commencementDueKobo = Math.max(0, commencementTargetKobo - approvedCommitmentCreditKobo);
  const finalDueKobo = projectTotalKobo - approvedCommitmentCreditKobo - commencementDueKobo;

  return Object.freeze({
    currency: "NGN",
    projectTotalKobo,
    approvedCommitmentCreditKobo,
    commencementTargetKobo,
    commencementDueKobo,
    finalDueKobo,
    totalRemainingKobo: commencementDueKobo + finalDueKobo,
  });
}

export function calculateProfessionalInstalments(professionalFeeKobo) {
  assertEvenKobo(professionalFeeKobo, "Professional fee");
  return Object.freeze({
    currency: "NGN",
    professionalFeeKobo,
    commencementPayableKobo: professionalFeeKobo / 2,
    completionPayableKobo: professionalFeeKobo / 2,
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
