import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const logoPath = resolve(dirname(fileURLToPath(import.meta.url)), "../../web/public/brand/reevizit-wordmark.svg");
const logoSvg = readFileSync(logoPath, "utf8");
const logoPaths = [...logoSvg.matchAll(/<path\s+fill="([^"]+)"[^>]*d="([^"]+)"/g)].map((match) => ({ fill: match[1], d: match[2] }));
const symbolSvg = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../web/public/favicon.svg"), "utf8");
const symbolPath = symbolSvg.match(/<path\s+fill="([^"]+)"[^>]*d="([^"]+)"/);

const escapePdf = (value) => String(value ?? "").normalize("NFKD")
  .replace(/[^\x20-\x7E]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

function svgPathToPdf(d, x, y, scale, viewBoxHeight = 157) {
  const tokens = d.match(/[MLZ]|-?\d+(?:\.\d+)?/g) ?? [];
  let i = 0, command = null, output = [];
  while (i < tokens.length) {
    if (/^[MLZ]$/.test(tokens[i])) command = tokens[i++];
    if (command === "Z") { output.push("h"); command = null; continue; }
    if (command === "M" || command === "L") {
      const px = Number(tokens[i++]), py = Number(tokens[i++]);
      const tx = x + px * scale, ty = y + (157 - py) * scale;
      output.push(tx.toFixed(2) + " " + ty.toFixed(2) + (command === "M" ? " m" : " l"));
      if (command === "M") command = "L";
    }
  }
  return output.join(" ");
}

function text(x, y, value, size = 9, font = "F1", color = "0.91 0.89 0.85") {
  return "BT /" + font + " " + size + " Tf " + color + " rg 1 0 0 1 " + x + " " + y + " Tm (" + escapePdf(value) + ") Tj ET";
}
function rect(x, y, w, h, color, radius = false) {
  if (!radius) return "q " + color + " rg " + x + " " + y + " " + w + " " + h + " re f Q";
  const r = 10, k = 0.55228475;
  return ["q", color + " rg", (x+r)+" "+y+" m", (x+w-r)+" "+y+" l",
    (x+w-r+r*k)+" "+y+" "+(x+w)+" "+(y+r-r*k)+" "+(x+w)+" "+(y+r)+" c",
    (x+w)+" "+(y+h-r)+" l", (x+w)+" "+(y+h-r+r*k)+" "+(x+w-r+r*k)+" "+(y+h)+" "+(x+w-r)+" "+(y+h)+" c",
    (x+r)+" "+(y+h)+" l", (x+r-r*k)+" "+(y+h)+" "+x+" "+(y+h-r+r*k)+" "+x+" "+(y+h-r)+" c",
    x+" "+(y+r)+" l", x+" "+(y+r-r*k)+" "+(x+r-r*k)+" "+y+" "+(x+r)+" "+y+" c", "f Q"].join(" ");
}

export function createReceiptPdf(lines) {
  const values = new Map();
  let section = "";
  for (const line of lines) {
    if (["CUSTOMER","CONSULTATION","PROJECT","PAYMENT DETAILS","CONSULTATION CREDIT","PROJECT FINANCIAL SUMMARY","IMPORTANT"].includes(line)) { section = line; continue; }
    const split = line.indexOf(": ");
    if (split > 0) values.set(section + ":" + line.slice(0, split), line.slice(split + 2));
  }
  const receiptNumber = lines[lines.indexOf("RECEIPT NUMBER") + 1] ?? "";
  const issuedDate = values.get(":Date issued") ?? "";
  const amount = lines[lines.indexOf("PAYMENT CONFIRMED") + 1] ?? "";
  const customer = [
    ["RECEIVED FROM", values.get("CUSTOMER:Name")],
    ["EMAIL", values.get("CUSTOMER:Email")],
    ["PHONE", values.get("CUSTOMER:Phone")],
  ].filter((entry) => entry[1]);
  const consultation = values.get("CONSULTATION:Reference");
  const project = [
    ["PROJECT REFERENCE", values.get("PROJECT:Project reference")],
    ["PROJECT", values.get("PROJECT:Project")],
    ["INVOICE", values.get("PROJECT:Invoice")],
  ].filter((entry) => entry[1]);
  const payment = ["Description","Payment method","Payment reference","Date paid"].map((k) => [k, values.get("PAYMENT DETAILS:" + k)]).filter((x) => x[1]);
  const credit = values.get("CONSULTATION CREDIT:Credit status");
  const financial = ["Agreed project total"].map((k) => values.get("PROJECT FINANCIAL SUMMARY:" + k)).filter(Boolean);
  const disclaimer = lines[lines.indexOf("IMPORTANT") + 1] ?? "This receipt confirms only the payment shown above.";
  const commands = [
    rect(0,0,595,842,"0.055 0.055 0.055"),
    rect(0,0,595,7,"1 0.36 0.08"),
  ];
  if (symbolPath) commands.push("q 1 0.36 0.08 rg " + svgPathToPdf(symbolPath[2],42,764,0.16,256) + " f Q");
  const logoScale = 0.36, logoX = 94, logoY = 756;
  for (const p of logoPaths) {
    const color = p.fill.toLowerCase() === "#ff912a" ? "1 0.36 0.08" : "1 1 1";
    commands.push("q " + color + " rg " + svgPathToPdf(p.d,logoX,logoY,logoScale) + " f Q");
  }
  commands.push(text(430,790,"RECEIPT",27,"F2","0.96 0.94 0.90"));
  commands.push(text(432,772,"PAYMENT CONFIRMATION",7,"F1","0.75 0.72 0.68"));
  commands.push("q 0.35 0.35 0.35 RG 42 738 m 553 738 l S Q");

  const issued = values.get(":" + "issued_at") || "";
  commands.push(text(44,714,"RECEIPT NO.",7,"F2","0.67 0.64 0.60"));
  commands.push(text(44,694,receiptNumber,12,"F2","1 1 1"));
  commands.push(text(255,714,"DATE ISSUED",7,"F2","0.67 0.64 0.60"));
  commands.push(text(255,694,issuedDate ? issuedDate.slice(0,10) : "—",10,"F2","1 1 1"));
  commands.push(text(430,714,"PAYMENT STATUS",7,"F2","0.67 0.64 0.60"));
  commands.push(rect(430,682,84,23,"1 0.36 0.08",true));
  commands.push(text(445,690,"✓ PAID",10,"F2","0.08 0.07 0.06"));
  commands.push("q 0.30 0.30 0.30 RG 42 670 m 553 670 l S Q");

  let y = 642;
  const row = (label,value) => {
    if (!value) return;
    commands.push(text(44,y,label.toUpperCase(),7,"F2","0.62 0.59 0.55"));
    commands.push(text(205,y,value,10,"F1","0.96 0.94 0.90"));
    y -= 25;
    commands.push("q 0.22 0.22 0.22 RG 42 "+(y+12)+" m 553 "+(y+12)+" l S Q");
  };
  customer.forEach(([label,value])=>row(label,value));
  if (consultation) row("CONSULTATION REFERENCE",consultation);
  project.forEach(([label,value])=>row(label,value));
  y -= 3;
  commands.push(text(44,y,"PAYMENT DETAILS",9,"F2","1 0.45 0.14")); y -= 22;
  for (const [label,value] of payment) row(label,value);
  if (credit) row("CONSULTATION CREDIT STATUS",credit);

  commands.push(rect(42,Math.max(188,y-75),511,70,"0.94 0.92 0.87",true));
  const amountY = Math.max(188,y-75);
  commands.push(text(60,amountY+49,"AMOUNT RECEIVED",7,"F2","0.28 0.25 0.22"));
  commands.push(text(60,amountY+20,amount,21,"F2","0.06 0.06 0.06"));
  commands.push("q 0.72 0.68 0.62 RG 332 "+(amountY+12)+" m 332 "+(amountY+58)+" l S Q");
  commands.push(text(350,amountY+39,"PROCESSING FEES",7,"F2","0.28 0.25 0.22"));
  commands.push(text(350,amountY+24,"Are absorbed by Reevizit.",8,"F1","0.20 0.18 0.16"));
  if (financial.length) commands.push(text(44,amountY-22,"AGREED PROJECT TOTAL: "+financial[0],9,"F2","0.96 0.94 0.90"));
  const noteY = Math.max(92,amountY-56);
  commands.push(text(44,noteY,"IMPORTANT",7,"F2","1 0.45 0.14"));
  const words = disclaimer.split(/\s+/); let line="", yy=noteY-17;
  for (const word of words) {
    const next = line ? line+" "+word : word;
    if (next.length > 92) { commands.push(text(44,yy,line,8,"F1","0.72 0.70 0.67")); yy -= 13; line=word; }
    else line=next;
  }
  if (line) commands.push(text(44,yy,line,8,"F1","0.72 0.70 0.67"));
  commands.push("q 0.32 0.32 0.32 RG 42 66 m 553 66 l S Q");
  commands.push(text(44,42,"REEVIZIT.CO",8,"F2","0.96 0.94 0.90"));
  commands.push(text(430,42,"THANK YOU FOR CHOOSING REEVIZIT",7,"F1","0.72 0.70 0.67"));

  const stream=commands.join("\n");
  const objects=[
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    "<< /Length "+Buffer.byteLength(stream,"ascii")+" >>\nstream\n"+stream+"\nendstream"
  ];
  let pdf="%PDF-1.4\n", offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf,"ascii"));pdf+=(index+1)+" 0 obj\n"+object+"\nendobj\n";});
  const xref=Buffer.byteLength(pdf,"ascii");
  pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,"0")+" 00000 n \n";
  pdf+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF";
  return Buffer.from(pdf,"ascii");
}

export function sendReceiptPdf(response, filename, lines) {
  const pdf=createReceiptPdf(lines);
  response.writeHead(200,{"content-type":"application/pdf","content-length":String(pdf.length),
    "content-disposition":'attachment; filename="'+filename+'"',"cache-control":"no-store","x-content-type-options":"nosniff"});
  response.end(pdf);
}
