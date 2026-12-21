import test from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { createFinanceZipArchive } from "../src/finance-exports.js";
import { createFinancialOperationsRoutes } from "../src/modules/financial-operations/routes.js";

test("finance ZIP bundle contains independently readable files", () => {
  const archive=createFinanceZipArchive([
    {name:"payments.csv",content:"Reference,Currency,Amount\r\nRVZ-1,NGN,1000\r\n"},
    {name:"README.txt",content:"Reevizit finance export"},
  ]);
  assert.equal(archive.readUInt32LE(0),0x04034b50);
  let offset=0;
  const files=new Map();
  while(archive.readUInt32LE(offset)===0x04034b50){
    const nameLength=archive.readUInt16LE(offset+26),extraLength=archive.readUInt16LE(offset+28);
    const compressedSize=archive.readUInt32LE(offset+18),name=archive.subarray(offset+30,offset+30+nameLength).toString("utf8");
    const dataStart=offset+30+nameLength+extraLength;
    files.set(name,inflateRawSync(archive.subarray(dataStart,dataStart+compressedSize)).toString("utf8"));
    offset=dataStart+compressedSize;
  }
  assert.equal(files.get("payments.csv"),"Reference,Currency,Amount\r\nRVZ-1,NGN,1000\r\n");
  assert.equal(files.get("README.txt"),"Reevizit finance export");
  assert.equal(archive.readUInt32LE(offset),0x02014b50);
});


test("legacy finance CSV export is scoped to the server payment environment and labels the file", async () => {
  const requests = [];
  const output = {};
  const handle = createFinancialOperationsRoutes({
    config: { paystackMode: "test" },
    databaseGet: async (path) => { requests.push(path); return { data: [] }; },
    sendJson: (response, status, body) => { output.status = status; output.body = body; },
    readJson: async () => ({}),
    callAdminRpc: async () => ({}),
    UUID_PATTERN: /^[0-9a-f-]{36}$/i,
    createHash: () => ({ update: () => ({ digest: () => "mock" }) }),
    parseCount: () => 0,
    sendCsv: (response, filename, headers, rows) => { output.filename = filename; output.headers = headers; output.rows = rows; },
    auditDocument: async () => {},
    writeAudit: async () => {},
    supabaseHeaders: () => ({}),
    sendPdf: () => {},
    createFinanceExportJob: async () => ({}),
    getFinanceExportJob: async () => null,
    buildSettlementIndexes: () => ({}),
    reconcilePaystackSettlement: () => ({}),
  });
  const url = new URL("https://api.reevizit.test/api/v1/admin/finance/export?type=payments&from=2026-12-01T00:00:00.000Z&to=2026-12-02T00:00:00.000Z");
  await handle({ method: "GET" }, {}, url, { id: "admin-user" });
  assert.equal(output.filename, "reevizit-payments-2026-12-01-to-2026-12-02.csv");
  assert.ok(output.headers.includes("Environment"));
  assert.ok(requests.length > 0);
  assert.ok(requests.every((query) => query.includes("environment=eq.test")));
});
