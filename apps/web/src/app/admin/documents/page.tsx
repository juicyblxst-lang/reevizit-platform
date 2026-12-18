"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";
import pageStyles from "./documents.module.css";

type AdminUser = { id: string; email: string };

const templates = [
  { group: "Introduction & sales", items: [
    ["Company Profile", "Company introduction and business development.", "https://www.canva.com/d/D7-ADSSdCUa0lIG"],
    ["Company Presentation", "Structured company introduction for meetings.", "https://www.canva.com/d/MmRKlEh4nR8OQEY"],
    ["Sales & Capabilities Presentation", "Explain Creative and Technology capabilities in a sales conversation.", "https://www.canva.com/d/ywiKPdRncq_lJ8a"],
  ]},
  { group: "Client project documents", items: [
    ["Project Brief", "Prepare after consultation to confirm objectives, scope, deliverables and responsibilities.", "https://www.canva.com/d/2hBxKoD4ksCqo-L"],
    ["Service Proposal", "Use when the client needs a recommended solution and delivery approach.", "https://www.canva.com/d/OoD8lhxpIZIa2QY"],
    ["Official Business Letter", "Formal correspondence, appointment or handover communication.", "https://www.canva.com/d/30yOzgRLWItB8fr"],
  ]},
  { group: "Corporate stationery", items: [
    ["Letterhead", "Formal company correspondence and printable documents.", "https://www.canva.com/d/i1e7mQpjYwlZfMe"],
    ["Business Envelope", "Physical correspondence; populate sender and recipient details.", "https://www.canva.com/d/Y8wKlhn-6qI2NPB"],
    ["Business Card", "Networking and in-person introductions.", "https://www.canva.com/d/J0c8sNMQEnRHi7o"],
    ["Email Signature", "Official email identity; adapt the approved signature for the authorised sender.", "https://www.canva.com/d/tjYtbNMFmLgzW7D"],
  ]},
  { group: "Commercial visual references — do not issue manually", items: [
    ["Quotation design reference", "Approved Canva layout; actual issued quotations must be created in Admin Operations.", "https://www.canva.com/d/urArc_HEm5TFdJs"],
    ["Invoice design reference", "Approved Canva layout; actual issued invoices must be created in Admin Operations.", "https://www.canva.com/d/MXInTOFBA3qdizY"],
    ["Receipt design reference", "Approved Canva layout; actual receipts must be generated from verified system payments.", "https://www.canva.com/d/Uy0YgVM59IuU63V"],
  ]},
  { group: "Internal operations & presentations", items: [
    ["Internal Report", "Internal progress, risks, decisions and action tracking.", "https://www.canva.com/d/cXXQYag2LiV5iPP"],
    ["Presentation Master", "Duplicate this master for future approved presentations.", "https://www.canva.com/d/nQ7THeRUNWJBT3A"],
  ]},
];

const systemDocs = [
  { title: "Quotation", detail: "Create, version, issue and record WhatsApp acceptance/decline in Commercial Operations.", href: "/admin/operations", action: "Open Commercial Operations" },
  { title: "Invoice", detail: "Create and issue against an authorised project in Commercial Operations.", href: "/admin/operations", action: "Open Commercial Operations" },
  { title: "Payment Receipt", detail: "Use the system-generated receipt after payment verification. Do not create a duplicate Canva receipt for a system-recorded transaction.", href: "/admin/finance", action: "Open Finance" },
];

const stages = [
  { n: "01", title: "Introduction", trigger: "A prospect needs to understand Reevizit.", docs: "Company Profile, Company Presentation or Sales & Capabilities deck. Business card and email signature support contact.", owner: "Founder / authorised representative", next: "Direct the prospect to the relevant catalogue offering." },
  { n: "02", title: "Service identification", trigger: "The prospect's need is understood.", docs: "Published Service Catalogue and relevant service/package page. No proposal or quote yet.", owner: "Client-facing representative", next: "Prospect selects the relevant offering." },
  { n: "03", title: "Consultation commitment", trigger: "The prospect selects an offering and pays the 10% commitment fee.", docs: "Checkout record and system-generated consultation receipt after payment verification.", owner: "System + authorised operations", next: "Secure and coordinate the consultation." },
  { n: "04", title: "Consultation & scope", trigger: "The consultation has clarified the actual project.", docs: "Project Brief; Service Proposal only when a recommended/custom solution needs explanation; then create a quote in the system.", owner: "Founder / project lead", next: "Client reviews the commercial offer." },
  { n: "05", title: "Commercial acceptance", trigger: "The client accepts or declines the issued quote.", docs: "System quotation. Record the decision and channel (normally WhatsApp). The persistent project record was created when the 10% commitment payment was verified; acceptance attaches the commercial agreement to that existing project.", owner: "Founder / authorised commercial representative", next: "Accepted quote becomes the commercial authorisation and is attached to the existing project." },
  { n: "06", title: "Project payment", trigger: "Project scope and payment milestone are agreed.", docs: "Invoice and receipt records follow the approved project payment schedule: 10% commitment, 40% additional upfront on quote acceptance, and 50% on completion before final handover. A receipt is issued for each verified successful payment.", owner: "Finance / authorised operations", next: "The commitment payment secures consultation only. Work starts only after quote acceptance and the required 50% upfront total has been received." },
  { n: "07", title: "Execution", trigger: "The project is authorised to proceed.", docs: "Project Brief as delivery reference; Internal Report for internal tracking; Official Business Letter only when formal correspondence is needed.", owner: "Project lead / operations", next: "Track milestones, changes, risks and handover readiness." },
  { n: "08", title: "Completion & handover", trigger: "Deliverables are ready and payment requirements are satisfied.", docs: "Project Brief and Work Order for scope and assignment checks; final invoice/receipt where applicable; handover letter when useful.", owner: "Project lead + finance", next: "Admin manually records the project status as Done after completion; payment and accounting statuses remain separate." },
  { n: "09", title: "Ongoing relationship", trigger: "Follow-on work or a new stakeholder opportunity arises.", docs: "Company Profile, presentations, Official Business Letter and Email Signature as appropriate.", owner: "Founder / authorised representative", next: "Return to service identification for the new requirement." },
];

export default function AdminDocumentsPage() {
  const router = useRouter();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/v1/admin/session", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body?.error?.message ?? "An authorised admin session is required.");
        if (active) setUser(body.user);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to verify admin access.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <main className={styles.authPage}><p>Verifying authorised access…</p></main>;
  if (!user) return <main className={styles.authPage}><section className={styles.authCard}><p className={styles.eyebrow}>REEVIZIT DOCUMENTS</p><h1>Access required.</h1><p className={styles.authIntro}>{error || "Sign in with an authorised administrator account to view internal document procedures."}</p><a className={styles.primaryButton} href="/admin">Return to admin sign-in</a></section></main>;

  return (
    <main className={styles.dashboard}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/">REEVIZIT<span> / ADMIN</span></a>
        <p className={styles.sideLabel}>WORKSPACE</p>
        <a className={styles.sideNavLink} href="/admin">Inquiries</a>
        <a className={styles.sideNavLink} href="/admin/catalogue">Catalogue</a>
        <a className={styles.sideNavLink} href="/admin/operations">Quotes / Projects / Invoices</a>
        <a className={styles.sideNavLink} href="/admin/finance">Finance</a>
        <a className={styles.sideNavLink} href="/admin/tasks">Operations tasks</a>
        <a className={styles.sideNavLink} href="/admin/activity">Activity</a>
        <div className={styles.sideAccount}><span>{user.email}</span><button type="button" onClick={() => router.push("/admin")}>Back to admin</button></div>
      </aside>
      <section className={styles.main}>
        <header className={styles.topbar}><span>ADMINISTRATION / DOCUMENTS</span><nav aria-label="Admin workspaces"><a href="/admin/operations">Commercial operations</a><a href="/admin/finance">Finance</a></nav><span className={styles.access}>AUTHORIZED SESSION</span></header>
        <div className={styles.pageIntro}><div><p className={styles.eyebrow}>REEVIZIT OPERATIONS STANDARD</p><h1>Document <em>workflow.</em></h1><p>Which approved document to use, when to use it, and where the official record lives.</p></div></div>
        <div className={pageStyles.notice}><strong>Operating rule</strong><span>Use the right document at the right stage. The system is the source of truth for quotations, invoices, payments and receipts; Canva is the approved template library for supporting documents.</span></div>
        <section className={pageStyles.section}>
          <div className={pageStyles.sectionHeading}><p className={styles.eyebrow}>CLIENT JOURNEY</p><h2>Document sequence</h2></div>
          <div className={pageStyles.stageList}>
            {stages.map((stage) => <article className={pageStyles.stage} key={stage.n}>
              <span className={pageStyles.stageNumber}>{stage.n}</span>
              <div><h3>{stage.title}</h3><p className={pageStyles.trigger}>{stage.trigger}</p><p><strong>Use:</strong> {stage.docs}</p><p><strong>Owner:</strong> {stage.owner}</p><p className={pageStyles.next}><strong>Next:</strong> {stage.next}</p></div>
            </article>)}
          </div>
        </section>
        <section className={pageStyles.section}>
          <div className={pageStyles.sectionHeading}><p className={styles.eyebrow}>SYSTEM-ISSUED COMMERCIAL RECORDS</p><h2>Use the admin system</h2><p>These records must not be duplicated manually in Canva for a transaction already recorded in Reevizit.</p></div>
          <div className={pageStyles.systemGrid}>{systemDocs.map((item) => <article className={pageStyles.systemCard} key={item.title}><h3>{item.title}</h3><p>{item.detail}</p><a href={item.href}>{item.action} ↗</a></article>)}</div>
        </section>
        <section className={pageStyles.section}>
          <div className={pageStyles.sectionHeading}><p className={styles.eyebrow}>APPROVED CANVA LIBRARY</p><h2>Supporting templates</h2><p>Duplicate the master before entering client-specific information. Do not modify the approved master design.</p></div>
          <div className={pageStyles.templateGroups}>{templates.map((group) => <div className={pageStyles.templateGroup} key={group.group}><h3>{group.group}</h3>{group.items.map(([title,detail,url]) => <article className={pageStyles.templateRow} key={title}><div><strong>{title}</strong><p>{detail}</p></div><a href={url} target="_blank" rel="noreferrer">Open Canva ↗</a></article>)}</div>)}</div>
          <p className={pageStyles.caution}>The Canva quotation, invoice and receipt designs are approved visual references only. Actual issued quotations, invoices and receipts must come from the Reevizit admin system until its PDF renderer is formally aligned with the approved Canva designs.</p>
        </section>
        <section className={pageStyles.section}>
          <div className={pageStyles.sectionHeading}><p className={styles.eyebrow}>NON-NEGOTIABLE CONTROLS</p><h2>Before issuing any document</h2></div>
          <ul className={pageStyles.rules}>
            <li>Verify client name, contact details, project reference, scope, dates, currency and amounts.</li>
            <li>The 10% consultation commitment is non-refundable and is credited exactly once toward the project price if the client proceeds. It secures consultation, not project delivery.</li>
            <li>Do not treat an invoice as proof of payment. Issue a receipt only after payment verification.</li>
            <li>A persistent project record is created immediately after verified commitment payment. An authorised person records quote acceptance against that same project; do not create a duplicate project.</li>
            <li>The customer payment schedule is 10% commitment + 40% additional upfront upon quote acceptance + 50% at completion before final handover. Each instalment is paid in full; no ad hoc partial payments.</li>
            <li>The commitment payment alone does not authorise delivery. Start work only after quote acceptance and receipt of the full 50% upfront amount.</li>
            <li>Keep Internal Reports and private project notes internal. Independent professionals are not Reevizit employees.</li>
            <li>Use system-generated numbers for quotes, projects, invoices and receipts. Never invent or reuse a number.</li>
            <li>Do not create duplicate manual Canva invoices, quotations or receipts for transactions already in the system.</li>
          </ul>
        </section>
        <footer className={pageStyles.footer}>Document owner: Reevizit Management · Version 1.0 · Internal use</footer>
      </section>
    </main>
  );
}
