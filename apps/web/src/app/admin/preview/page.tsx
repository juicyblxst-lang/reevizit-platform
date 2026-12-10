"use client";

import { useState } from "react";
import styles from "./preview.module.css";

type Section = "overview" | "inquiries" | "catalogue" | "commercial" | "finance" | "tasks" | "activity";

const nav: { id: Section; label: string; group: string }[] = [
  { id: "overview", label: "Overview", group: "WORKSPACE" },
  { id: "inquiries", label: "Inquiries", group: "WORKSPACE" },
  { id: "catalogue", label: "Catalogue", group: "WORKSPACE" },
  { id: "commercial", label: "Quotes / Projects / Invoices", group: "DELIVERY" },
  { id: "finance", label: "Finance & accounting", group: "CONTROL" },
  { id: "tasks", label: "Operations tasks", group: "CONTROL" },
  { id: "activity", label: "Activity log", group: "CONTROL" },
];

const inquiries = [
  { ref: "RVZ-INQ-00042", name: "Amara Okafor", service: "Brand identity", status: "Pending review", date: "10 Dec 2026" },
  { ref: "RVZ-INQ-00041", name: "Northstar Labs", service: "AI customer support agent", status: "Approved", date: "09 Dec 2026" },
  { ref: "RVZ-INQ-00040", name: "Tunde Adebayo", service: "Website design", status: "Converted", date: "08 Dec 2026" },
  { ref: "RVZ-INQ-00039", name: "Mosaic Ventures", service: "Payment & wallet platform", status: "Pending review", date: "07 Dec 2026" },
];
const services = [
  { name: "Logo design", division: "Design", price: "Starting at $150", status: "Published" },
  { name: "Logo & visual identity", division: "Design", price: "Starting at $250", status: "Published" },
  { name: "AI customer support agent", division: "Technology", price: "Starting at $1,499", status: "Published" },
  { name: "Payment & wallet platform", division: "Technology", price: "Starting at $10,000", status: "Published" },
  { name: "Crypto trading bot & analytics", division: "Technology", price: "Starting at $1,499", status: "Published" },
];
const quotes = [
  { ref: "RVZ-QT-00018", client: "Northstar Labs", total: "$4,800", status: "Sent" },
  { ref: "RVZ-QT-00017", client: "Tunde Adebayo", total: "₦2,400,000", status: "Accepted" },
  { ref: "RVZ-QT-00016", client: "Mosaic Ventures", total: "$12,500", status: "Draft" },
];
const projects = [
  { ref: "RVZ-PRJ-00009", title: "Northstar support agent", client: "Northstar Labs", status: "In progress" },
  { ref: "RVZ-PRJ-00008", title: "Corporate identity refresh", client: "Tunde Adebayo", status: "In progress" },
];
const invoices = [
  { ref: "RVZ-INV-00012", client: "Northstar Labs", total: "$2,400", status: "Issued" },
  { ref: "RVZ-INV-00011", client: "Tunde Adebayo", total: "₦1,200,000", status: "Paid" },
];
const tasks = [
  { title: "Follow up on Northstar consultation", type: "Consultation follow-up", priority: "High", due: "11 Dec 2026", status: "Open" },
  { title: "Verify incoming Paystack settlement", type: "Payment follow-up", priority: "Normal", due: "11 Dec 2026", status: "In progress" },
  { title: "Review November expense entries", type: "Expense review", priority: "Normal", due: "12 Dec 2026", status: "Waiting" },
];
const events = [
  { action: "Payment confirmed", entity: "Payment · RVZPAY-…07df", time: "09 Dec 2026 · 16:42" },
  { action: "Receipt issued", entity: "Receipt · RCT-2026-000047", time: "09 Dec 2026 · 16:42" },
  { action: "Catalogue starting prices updated", entity: "Catalogue · 3 technology services", time: "10 Dec 2026 · 08:43" },
  { action: "Project workspace updated", entity: "Project · RVZ-PRJ-00009", time: "08 Dec 2026 · 13:10" },
];

function Tag({ children }: { children: string }) {
  return <span className={styles.tag}>{children}</span>;
}
function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return <div className={styles.tableWrap}><table><thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{j === row.length - 1 ? <Tag>{cell}</Tag> : cell}</td>)}</tr>)}</tbody></table></div>;
}

export default function AdminPreviewPage() {
  const [active, setActive] = useState<Section>("overview");
  const [commercialTab, setCommercialTab] = useState<"quotes" | "projects" | "invoices">("quotes");
  const [financeTab, setFinanceTab] = useState<"summary" | "payments" | "ledger" | "reconciliation">("summary");
  const current = nav.find(n => n.id === active)!;
  return <main className={styles.shell}>
    <aside className={styles.sidebar}>
      <a className={styles.brand} href="/admin" aria-label="Reevizit admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit" /><span>ADMIN</span></a>
      <div className={styles.previewMark}>PREVIEW MODE <i>READ ONLY</i></div>
      {["WORKSPACE", "DELIVERY", "CONTROL"].map(group => <div className={styles.navGroup} key={group}>
        <p>{group}</p>{nav.filter(n => n.group === group).map(item => <button key={item.id} className={active === item.id ? styles.active : ""} onClick={() => setActive(item.id)}>{item.label}{item.id === "inquiries" && <small>04</small>}</button>)}
      </div>)}
      <div className={styles.sidebarFoot}><span className={styles.avatar}>R</span><div><strong>Reevizit owner</strong><small>Preview workspace</small></div></div>
    </aside>
    <section className={styles.content}>
      <header className={styles.topbar}><span>ADMINISTRATION <b>/</b> {current.label.toUpperCase()}</span><div><span className={styles.readonly}>SAMPLE DATA · NO LIVE RECORDS</span><a href="/">Public website ↗</a></div></header>
      <div className={styles.pageHead}><div><p className={styles.kicker}>REEVIZIT OPERATIONS</p><h1>{active === "overview" ? <>A clearer view of <em>business.</em></> : <>{current.label}<em>.</em></>}</h1><p>{active === "overview" ? "Your internal workspace, from first inquiry through delivery and financial control." : sectionDescription(active)}</p></div><span className={styles.date}>10 DECEMBER 2026</span></div>
      <div className={styles.notice}><span>i</span><p>This is a visual preview of the admin modules already present in the project. All records are illustrative. Actions and live API connections are intentionally disabled.</p></div>
      {active === "overview" && <Overview onOpen={setActive} />}
      {active === "inquiries" && <><div className={styles.stats}><Metric label="TOTAL INQUIRIES" value="42" note="All submitted requests" /><Metric label="PENDING REVIEW" value="08" note="Require your attention" /><Metric label="APPROVED" value="19" note="Ready for next step" /><Metric label="CONVERTED" value="11" note="Moved into delivery" /></div><Panel title="Inquiry inbox" subtitle="Review client requests, service selections and project briefs."><Table headers={["REFERENCE", "CLIENT", "SERVICE", "SUBMITTED", "STATUS"]} rows={inquiries.map(x => [x.ref, x.name, x.service, x.date, x.status])} /></Panel><Panel title="Inquiry review" subtitle="The selected record view supports contact details, brief, selected services and packages, status changes, internal notes and activity history."><div className={styles.detailGrid}><div><small>CLIENT</small><strong>Amara Okafor</strong><span>amara@example.com · +234 800 000 0000</span></div><div><small>REQUEST</small><strong>Brand identity package</strong><span>Logo, visual identity and brand guidelines</span></div><div><small>REVIEW STATUS</small><strong>Pending review</strong><span>Submitted 10 Dec 2026</span></div></div></Panel></>}
      {active === "catalogue" && <><div className={styles.stats}><Metric label="PUBLISHED SERVICES" value="12" note="Across design and technology" /><Metric label="PACKAGES" value="18" note="Service-linked offerings" /><Metric label="DIVISIONS" value="02" note="Design and technology" /><Metric label="DRAFTS" value="03" note="Not publicly visible" /></div><Panel title="Service catalogue" subtitle="Manage service descriptions, pricing guidance, deliverables, process and publication status."><Table headers={["SERVICE", "DIVISION", "PUBLIC PRICE", "STATUS"]} rows={services.map(x => [x.name, x.division, x.price, x.status])} /></Panel><div className={styles.twoCol}><Panel title="Service editor" subtitle="Create or edit a service, its summary, description and indicative pricing."><div className={styles.fakeForm}><label>Service name<input value="AI customer support agent" readOnly /></label><label>Division<input value="Technology" readOnly /></label><label>Starting price<input value="$1,499" readOnly /></label><label>Deliverables<textarea value="Discovery and requirements\nAgent design and implementation\nTesting and handover" readOnly /></label></div></Panel><Panel title="Package management" subtitle="Attach packages to a service, define scope and deliverables, and manage publication."><div className={styles.simpleRows}><p><b>Essential identity</b><Tag>Published</Tag></p><p><b>Complete identity system</b><Tag>Draft</Tag></p><p><b>Custom implementation</b><Tag>Published</Tag></p></div></Panel></div></>}
      {active === "commercial" && <><div className={styles.tabs}>{(["quotes", "projects", "invoices"] as const).map(t => <button className={commercialTab === t ? styles.tabActive : ""} onClick={() => setCommercialTab(t)} key={t}>{t}</button>)}</div>{commercialTab === "quotes" && <><Panel title="Quote register" subtitle="Prepare scoped, versioned quotes from approved inquiries or consultations."><Table headers={["QUOTE", "CLIENT", "TOTAL", "STATUS"]} rows={quotes.map(x => [x.ref, x.client, x.total, x.status])} /></Panel><Panel title="Quote workspace" subtitle="Line items, quantities, unit prices, discounts, assumptions, exclusions, terms, expiry and version history are supported in the existing workspace."><div className={styles.detailGrid}><div><small>QUOTE NUMBER</small><strong>RVZ-QT-00018</strong></div><div><small>VERSION</small><strong>Version 2</strong></div><div><small>VALID UNTIL</small><strong>20 Dec 2026</strong></div></div></Panel></>}
      {commercialTab === "projects" && <Panel title="Project register" subtitle="Track delivery after quote acceptance."><Table headers={["PROJECT", "TITLE", "CLIENT", "STATUS"]} rows={projects.map(x => [x.ref, x.title, x.client, x.status])} /><div className={styles.featureList}><span>Project milestones and target dates</span><span>Revision rounds and client acceptance</span><span>Deliverable links and project activity</span></div></Panel>}
      {commercialTab === "invoices" && <Panel title="Invoice register" subtitle="Create draft invoices, apply eligible consultation credits, issue invoices and download PDF documents."><Table headers={["INVOICE", "CLIENT", "TOTAL", "STATUS"]} rows={invoices.map(x => [x.ref, x.client, x.total, x.status])} /></Panel>}</>}
      {active === "finance" && <><div className={styles.stats}><Metric label="RECEIVED" value="₦500" note="Illustrative live payment" /><Metric label="RECORDED EXPENSES" value="₦0" note="Sample workspace value" /><Metric label="OUTSTANDING" value="₦0" note="No sample balance due" /><Metric label="LEDGER INTEGRITY" value="Balanced" note="Illustrative status" /></div><div className={styles.tabs}>{(["summary", "payments", "ledger", "reconciliation"] as const).map(t => <button className={financeTab === t ? styles.tabActive : ""} onClick={() => setFinanceTab(t)} key={t}>{t}</button>)}</div>
        {financeTab === "summary" && <><Panel title="Financial overview" subtitle="Separate currency views for received funds, expenses, net recorded cash and outstanding balances."><div className={styles.moneyGrid}><div><small>NGN · RECEIVED</small><strong>₦500.00</strong></div><div><small>NGN · EXPENSES</small><strong>₦0.00</strong></div><div><small>NGN · NET RECORDED</small><strong>₦500.00</strong></div><div><small>NGN · OUTSTANDING</small><strong>₦0.00</strong></div></div></Panel><Panel title="Cash flow" subtitle="Cash inflows, outflows, net movement and closing ledger balances by currency."><div className={styles.chart}><div style={{height:"30%"}}/><div style={{height:"55%"}}/><div style={{height:"42%"}}/><div style={{height:"78%"}}/><div style={{height:"62%"}}/><div style={{height:"90%"}}/></div></Panel></>}
        {financeTab === "payments" && <Panel title="Payments & receipts" subtitle="Provider references, received and applied amounts, status, verification events and issued receipts."><Table headers={["REFERENCE", "PROVIDER", "AMOUNT", "STATUS"]} rows={[["RVZPAY-…07df", "Paystack", "₦500.00", "Confirmed"], ["RVZPAY-SAMPLE-02", "Paystack", "₦125,000.00", "Pending"]]}/></Panel>}
        {financeTab === "ledger" && <Panel title="Accounting ledger" subtitle="Double-entry journals, trial balance, profit and loss and integrity checks."><Table headers={["ACCOUNT", "TYPE", "DEBIT", "CREDIT", "STATUS"]} rows={[["Paystack clearing", "Asset", "₦500.00", "—", "Balanced"], ["Consultation revenue", "Revenue", "—", "₦500.00", "Balanced"]]}/><p className={styles.footnote}>Sample journal: one debit and one credit, equal in value. No actual accounting records are shown.</p></Panel>}
        {financeTab === "reconciliation" && <><Panel title="Reconciliation control" subtitle="Compare internal records against provider activity and bank settlement information."><div className={styles.detailGrid}><div><small>PAYSTACK EVENTS</small><strong>1 matched</strong></div><div><small>BANK SETTLEMENTS</small><strong>1 pending review</strong></div><div><small>DISCREPANCIES</small><strong>0 detected</strong></div></div></Panel><Panel title="Finance operations" subtitle="The built workspace also includes bank statement CSV imports, settlement ingestion, exceptions, expenses and export jobs."/></>}</>}
      {active === "tasks" && <><div className={styles.stats}><Metric label="OPEN TASKS" value="06" note="Across operations" /><Metric label="IN PROGRESS" value="02" note="Currently underway" /><Metric label="HIGH PRIORITY" value="01" note="Needs attention" /><Metric label="COMPLETED" value="14" note="Illustrative total" /></div><Panel title="Operations queue" subtitle="Internal follow-ups, payment checks, reconciliation and administration tasks."><Table headers={["TASK", "TYPE", "PRIORITY", "DUE", "STATUS"]} rows={tasks.map(x => [x.title, x.type, x.priority, x.due, x.status])} /></Panel></>}
      {active === "activity" && <Panel title="Administrative activity" subtitle="Append-only record of important system and administrator actions."><div className={styles.timeline}>{events.map((e,i)=><div key={i}><i/><section><strong>{e.action}</strong><p>{e.entity}</p><small>{e.time}</small></section></div>)}</div></Panel>}
      <footer className={styles.footer}>REEVIZIT ADMIN · VISUAL PREVIEW · NOT CONNECTED TO LIVE OPERATIONS</footer>
    </section>
  </main>;
}

function sectionDescription(section: Section) {
  const descriptions: Record<Section, string> = {
    overview: "", inquiries: "Review incoming client requests and manage the first stage of the commercial pipeline.",
    catalogue: "Manage the services and packages presented on the public website.",
    commercial: "Move approved opportunities through quotes, projects and invoicing.",
    finance: "Monitor payments, accounting records, settlements and reconciliation controls.",
    tasks: "Coordinate internal follow-ups and operational work.",
    activity: "Review the recorded history of administrative and system actions.",
  };
  return descriptions[section];
}
function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className={styles.metric}><small>{label}</small><strong>{value}</strong><span>{note}</span></div>;
}
function Panel({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  return <section className={styles.panel}><header><div><h2>{title}</h2><p>{subtitle}</p></div><span>PREVIEW</span></header>{children}</section>;
}
function Overview({ onOpen }: { onOpen: (section: Section) => void }) {
  return <>
    <div className={styles.stats}><Metric label="TOTAL INQUIRIES" value="42" note="Client requests received" /><Metric label="ACTIVE PROJECTS" value="02" note="Currently in delivery" /><Metric label="OPEN TASKS" value="06" note="Internal operations" /><Metric label="PAYMENTS RECORDED" value="₦500" note="Illustrative sample only" /></div>
    <div className={styles.overviewGrid}><Panel title="Business pipeline" subtitle="From inquiry to delivery"><div className={styles.pipeline}>{[["Inquiries","42"],["Approved","19"],["Quotes sent","12"],["Projects","02"],["Invoices","02"]].map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div></Panel><Panel title="Needs attention" subtitle="Illustrative operational priorities"><div className={styles.simpleRows}><p><b>08 inquiries awaiting review</b><Tag>Review</Tag></p><p><b>1 settlement follow-up</b><Tag>Finance</Tag></p><p><b>1 high-priority task</b><Tag>Task</Tag></p></div></Panel></div>
    <div className={styles.quickLinks}>{nav.filter(n=>n.id!=="overview").map(n=><button key={n.id} onClick={()=>onOpen(n.id)}><span>{n.label}</span><b>Explore →</b></button>)}</div>
  </>;
}
