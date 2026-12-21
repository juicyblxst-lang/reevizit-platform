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

test("splits the accepted project value into a 50/50 plan after crediting the exact verified amount", () => {
  const schedule = calculateProjectPaymentSchedule({
    projectTotalKobo: 400000000,
    commitmentPaidKobo: 45000000,
  });
  assert.deepEqual(schedule, {
    currency: "NGN",
    projectTotalKobo: 400000000,
    commitmentPaidKobo: 45000000,
    initialHalfKobo: 200000000,
    additionalUpfrontDueKobo: 155000000,
    completionDueKobo: 200000000,
    outstandingAfterCommitmentKobo: 355000000,
  });
  assert.equal(
    schedule.commitmentPaidKobo + schedule.additionalUpfrontDueKobo + schedule.completionDueKobo,
    schedule.projectTotalKobo,
  );
  assert.deepEqual(calculateClientInstalments({
    projectTotalKobo: 400000000,
    commitmentPaidKobo: 45000000,
  }), schedule);
});

test("applies the same authoritative rule across varied totals and historical credits", () => {
  const scenarios = [
    { total: 1000000000, credit: 100000000 },
    { total: 725500123, credit: 45000000 },
    { total: 99999999, credit: 12500000 },
    { total: 1001, credit: 100 },
    { total: 800000000, credit: 200000000 },
  ];
  for (const { total, credit } of scenarios) {
    const schedule = calculateProjectPaymentSchedule({
      projectTotalKobo: total,
      commitmentPaidKobo: credit,
    });
    assert.equal(schedule.initialHalfKobo + (total - schedule.initialHalfKobo), total);
    assert.equal(credit + schedule.additionalUpfrontDueKobo + schedule.completionDueKobo, total);
    assert.equal(schedule.additionalUpfrontDueKobo + credit, schedule.initialHalfKobo);
    assert.equal(schedule.completionDueKobo, total - schedule.initialHalfKobo);
  }
});

test("requires administrative review when the verified credit already satisfies the initial half", () => {
  assert.throws(() => calculateProjectPaymentSchedule({
    projectTotalKobo: 100000,
    commitmentPaidKobo: 50000,
  }), /administrative schedule review/);
  assert.throws(() => calculateProjectPaymentSchedule({
    projectTotalKobo: 100000,
    commitmentPaidKobo: 100000,
  }), /less than the accepted project value/);
});

test("allocates odd-kobo project totals deterministically without losing value", () => {
  const customer = calculateProjectPaymentSchedule({
    projectTotalKobo: 1001,
    commitmentPaidKobo: 100,
  });
  assert.equal(customer.commitmentPaidKobo + customer.additionalUpfrontDueKobo + customer.completionDueKobo, 1001);
  assert.deepEqual(
    [customer.initialHalfKobo, customer.additionalUpfrontDueKobo, customer.completionDueKobo],
    [501, 401, 500],
  );
  const professional = calculateProfessionalInstalments(100001);
  assert.equal(professional.commencementPayableKobo + professional.completionPayableKobo, 100001);
  assert.deepEqual(
    [professional.commencementPayableKobo, professional.completionPayableKobo],
    [50000, 50001],
  );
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
