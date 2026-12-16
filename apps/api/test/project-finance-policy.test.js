import test from "node:test";
import assert from "node:assert/strict";
import {
  parseNgnKobo,
  formatNgnKobo,
  calculateClientInstalments,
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

test("applies approved consultation credit toward the first 50% funding target", () => {
  const schedule = calculateClientInstalments({
    projectTotalKobo: 100000000,
    approvedCommitmentCreditKobo: 10000000,
  });
  assert.deepEqual(schedule, {
    currency: "NGN",
    projectTotalKobo: 100000000,
    approvedCommitmentCreditKobo: 10000000,
    commencementTargetKobo: 50000000,
    commencementDueKobo: 40000000,
    finalDueKobo: 50000000,
    totalRemainingKobo: 90000000,
  });
});

test("does not require a second commencement collection when credit covers that instalment", () => {
  const schedule = calculateClientInstalments({
    projectTotalKobo: 100000000,
    approvedCommitmentCreditKobo: 60000000,
  });
  assert.equal(schedule.commencementDueKobo, 0);
  assert.equal(schedule.finalDueKobo, 40000000);
  assert.equal(schedule.totalRemainingKobo + schedule.approvedCommitmentCreditKobo, 100000000);
});

test("rejects commitment credit greater than project total", () => {
  assert.throws(() => calculateClientInstalments({
    projectTotalKobo: 100000000,
    approvedCommitmentCreditKobo: 100000001,
  }), /between zero and the project total/);
});

test("requires exact 50/50 splits at kobo precision", () => {
  assert.throws(() => calculateClientInstalments({ projectTotalKobo: 100000001 }), /exactly equal/);
  assert.throws(() => calculateProfessionalInstalments(100001), /exactly equal/);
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
