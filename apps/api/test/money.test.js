import test from "node:test";
import assert from "node:assert/strict";
import { roundDisplayPrice, formatDisplayMoney } from "../../../packages/shared/src/money.js";

test("USD indicative prices round upward to the next 50-dollar anchor", () => {
  assert.equal(roundDisplayPrice(1, "USD"), 50);
  assert.equal(roundDisplayPrice(50, "USD"), 50);
  assert.equal(roundDisplayPrice(50.01, "USD"), 100);
  assert.equal(roundDisplayPrice(251, "USD"), 300);
});

test("NGN display prices round upward to whole naira", () => {
  assert.equal(roundDisplayPrice(100.01, "NGN"), 101);
  assert.equal(roundDisplayPrice(100, "NGN"), 100);
});

test("display formatting applies the same USD price anchor", () => {
  assert.equal(formatDisplayMoney(251, "USD", { price: true }), "$300");
});
