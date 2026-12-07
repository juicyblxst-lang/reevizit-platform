import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = "apps/web/.next/static";
const credentialPatterns = [
  /sk_(?:test|live)_[A-Za-z0-9]{20,}/,
  /sb_secret_[A-Za-z0-9_-]{20,}/,
];

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

let files;
try {
  files = await filesUnder(root);
} catch (error) {
  if (error?.code === "ENOENT") {
    console.error("Public build output is missing; run the web build before this check.");
    process.exit(1);
  }
  throw error;
}

const findings = [];
for (const path of files) {
  const content = await readFile(path, "utf8");
  for (const pattern of credentialPatterns) {
    if (pattern.test(content)) {
      findings.push(path);
      break;
    }
  }
  if (findings.includes(path)) continue;

  const jwtPattern = /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g;
  for (const match of content.matchAll(jwtPattern)) {
    try {
      const payload = JSON.parse(Buffer.from(match[0].split(".")[1], "base64url").toString("utf8"));
      if (payload.role === "service_role") {
        findings.push(path);
        break;
      }
    } catch {
      // Non-JWT strings that resemble compact tokens are ignored.
    }
  }
}

if (findings.length) {
  console.error("Potential server credential material found in public client build output:");
  for (const path of [...new Set(findings)]) console.error(" - " + path);
  process.exit(1);
}

console.log("PASS: no recognizable Paystack secret or Supabase service-role credential found in public build assets.");
