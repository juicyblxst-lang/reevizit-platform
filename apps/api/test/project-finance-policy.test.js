import test from "node:test";
import assert from "node:assert/strict";
import {
  parseNgnKobo,
  formatNgnKobo,
  calculateClientInstalments,
  calculateProjectPaymentSchedule,
  calculateProfessionalInstalments,
  assertExactInstalmentPayment,
  canReleaseProfessionalPayout,
} from "../src/project-finance-policy.js";

test("parses and formats NGN in exact kobo without floating-point arithmetic", () => {
  assert.equal(parseNgnKobo("1250000"), 125000000);
  assert.equal(parseNgnKobo("1250000.50"), 125000050);
  assert.equal(formatNgnKobo(125000050), "1250000.50");
  assert.throws(() => parseNgnKobo("1.005"), /at most two decimal places/);
  assert.throws(() => parseNgnKobo("-1"), /non-negative/);
});

test("applies the approved 10/40/50 customer schedule and credits the commitment once", () => {
  const schedule = calculateProjectPaymentSchedule({
    projectTotalKobo: 1000000000,
    commitmentPaidKobo: 100000000,
  });
  assert.deepEqual(schedule, {
    currency: "NGN",
    projectTotalKobo: 1000000000,
    commitmentPaidKobo: 100000000,
    additionalUpfrontDueKobo: 400000000,
    completionDueKobo: 500000000,
    outstandingAfterCommitmentKobo: 900000000,
  });
  assert.deepEqual(calculateClientInstalments({
    projectTotalKobo: 1000000000,
    commitmentPaidKobo: 100000000,
  }), schedule);
});

test("allocates odd-kobo customer and professional totals deterministically without losing value", () => {
  const customer = calculateProjectPaymentSchedule({
    projectTotalKobo: 1001,
    commitmentPaidKobo: 100,
  });
  assert.equal(customer.commitmentPaidKobo + customer.additionalUpfrontDueKobo + customer.completionDueKobo, 1001);
  assert.deepEqual(
    [customer.commitmentPaidKobo, customer.additionalUpfrontDueKobo, customer.completionDueKobo],
    [100, 400, 501],
  );
  const professional = calculateProfessionalInstalments(100001);
  assert.equal(professional.commencementPayableKobo + professional.completionPayableKobo, 100001);
  assert.deepEqual(
    [professional.commencementPayableKobo, professional.completionPayableKobo],
    [50000, 50001],
  );
});

test("rejects a commitment that does not match the 10% project commitment", () => {
  assert.throws(() => calculateProjectPaymentSchedule({
    projectTotalKobo: 100000,
    commitmentPaidKobo: 9000,
  }), /must equal the 10%/);
});

test("calculates professional compensation as two equal 50% obligations", () => {
  assert.deepEqual(calculateProfessionalInstalments(70000000), {
    currency: "NGN",
    professionalFeeKobo: 70000000,
    commencementPayableKobo: 35000000,
    completionPayableKobo: 35000000,
  });
});

test("rejects underpayments and overpayments against an exact payment request", () => {
  assert.equal(assertExactInstalmentPayment({ requestedKobo: 50000000, receivedKobo: 50000000 }), true);
  assert.throws(
    () => assertExactInstalmentPayment({ requestedKobo: 50000000, receivedKobo: 25000000 }),
    (error) => error.code === "PAYMENT_UNDERPAYMENT",
  );
  assert.throws(
    () => assertExactInstalmentPayment({ requestedKobo: 50000000, receivedKobo: 52000000 }),
    (error) => error.code === "PAYMENT_OVERPAYMENT",
  );
});

test("professional payout waits for client settlement unless working capital is approved", () => {
  assert.deepEqual(canReleaseProfessionalPayout({
    obligationStatus: "due",
    payoutStatus: "pending",
    clientFundsSettled: false,
  }), { allowed: false, reason: "CLIENT_FUNDS_NOT_SETTLED" });

  assert.deepEqual(canReleaseProfessionalPayout({
    obligationStatus: "due",
    payoutStatus: "pending",
    clientFundsSettled: false,
    workingCapitalApproved: true,
  }), { allowed: true, fundingSource: "APPROVED_WORKING_CAPITAL" });

  assert.deepEqual(canReleaseProfessionalPayout({
    obligationStatus: "due",
    payoutStatus: "pending",
    clientFundsSettled: true,
  }), { allowed: true, fundingSource: "CLIENT_SETTLED_FUNDS" });
});

test("does not permit duplicate or premature professional payouts", () => {
  assert.deepEqual(canReleaseProfessionalPayout({
    obligationStatus: "pending",
    payoutStatus: "pending",
    clientFundsSettled: true,
  }), { allowed: false, reason: "OBLIGATION_NOT_DUE" });

  assert.deepEqual(canReleaseProfessionalPayout({
    obligationStatus: "due",
    payoutStatus: "confirmed",
    clientFundsSettled: true,
  }), { allowed: false, reason: "ALREADY_PAID" });

  assert.deepEqual(canReleaseProfessionalPayout({
    obligationStatus: "due",
    payoutStatus: "initiated",
    clientFundsSettled: true,
  }), { allowed: false, reason: "PAYOUT_ALREADY_IN_PROGRESS" });
});
