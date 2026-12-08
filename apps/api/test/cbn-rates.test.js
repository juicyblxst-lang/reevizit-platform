import test from "node:test";
import assert from "node:assert/strict";
import { parseCbnUsdNgnCentralRate } from "../src/cbn-rates.js";

test("uses the latest published CBN USD central rate", () => {
  const rows = [
    { currency: "US DOLLAR", ratedate: "2026-12-04T00:00:00", buyingrate: "1384.57", centralrate: "1385.07", sellingrate: "1385.57" },
    { currency: "EURO", ratedate: "2026-12-08", buyingrate: "1500", centralrate: "1501", sellingrate: "1502" },
    { currency: "US DOLLAR", ratedate: "2026-12-07", buyingrate: "1386.64", centralrate: "1387.14", sellingrate: "1387.64" },
  ];
  assert.deepEqual(parseCbnUsdNgnCentralRate(rows), { rateDate: "2026-12-07", rate: 1387.14 });
});

test("rejects malformed, missing and inverted CBN rate rows", () => {
  assert.equal(parseCbnUsdNgnCentralRate(null), null);
  assert.equal(parseCbnUsdNgnCentralRate([{ currency: "EURO", ratedate: "2026-12-07", buyingrate: "1", centralrate: "2", sellingrate: "3" }]), null);
  assert.equal(parseCbnUsdNgnCentralRate([{ currency: "US DOLLAR", ratedate: "not-a-date", buyingrate: "1", centralrate: "2", sellingrate: "3" }]), null);
  assert.equal(parseCbnUsdNgnCentralRate([{ currency: "US DOLLAR", ratedate: "2026-12-07", buyingrate: "3", centralrate: "2", sellingrate: "1" }]), null);
});

test("rejects conflicting duplicate USD central rates for the same date", () => {
  const rows = [
    { currency: "US DOLLAR", ratedate: "2026-12-07", buyingrate: "1386.64", centralrate: "1387.14", sellingrate: "1387.64" },
    { currency: "US DOLLAR", ratedate: "2026-12-07", buyingrate: "1386.64", centralrate: "1390.14", sellingrate: "1390.64" },
  ];
  assert.equal(parseCbnUsdNgnCentralRate(rows), null);
});
