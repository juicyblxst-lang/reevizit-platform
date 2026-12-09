import test from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { createFinanceZipArchive } from "../src/finance-exports.js";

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
