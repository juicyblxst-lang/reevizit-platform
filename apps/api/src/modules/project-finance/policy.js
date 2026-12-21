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

// The accepted project value and the verified amount already received are
// separate financial facts. The original commitment is credited exactly as
// paid; the remaining balance is split so that total upfront funding (credit
// plus additional commencement payment) reaches 50% of the accepted value.
// Integer arithmetic preserves exact kobo and assigns rounding remainder to
// the completion instalment.
export function calculateProjectPaymentSchedule({ projectTotalKobo, commitmentPaidKobo }) {
  assertPositiveKobo(projectTotalKobo, "Project total");
  assertPositiveKobo(commitmentPaidKobo, "Commitment paid");
  if (commitmentPaidKobo >= projectTotalKobo) {
    throw new RangeError("Verified credit must be less than the accepted project value.");
  }
  const total = BigInt(projectTotalKobo);
  const initialHalfKobo = Number((total + 1n) / 2n);
  const additionalUpfrontDueKobo = initialHalfKobo - commitmentPaidKobo;
  const completionDueKobo = projectTotalKobo - commitmentPaidKobo - additionalUpfrontDueKobo;
  if (additionalUpfrontDueKobo <= 0) {
    throw new RangeError("Verified credit already satisfies the initial 50% tranche; administrative schedule review is required.");
  }
  if (completionDueKobo <= 0) {
    throw new RangeError("Project total is too small to produce a positive completion instalment.");
  }
  return Object.freeze({
    currency: "NGN",
    projectTotalKobo,
    commitmentPaidKobo,
    initialHalfKobo,
    additionalUpfrontDueKobo,
    completionDueKobo,
    outstandingAfterCommitmentKobo: additionalUpfrontDueKobo + completionDueKobo,
  });
}

export function calculateClientInstalments({ projectTotalKobo, commitmentPaidKobo }) {
  return calculateProjectPaymentSchedule({ projectTotalKobo, commitmentPaidKobo });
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
