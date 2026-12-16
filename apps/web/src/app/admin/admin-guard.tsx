"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import styles from "./admin.module.css";

type AccessState = "checking" | "authorized" | "unauthorized" | "error";

export default function AdminGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<AccessState>("checking");

  useEffect(() => {
    if (pathname === "/admin/access") {
      setState("authorized");
      return;
    }
    let active = true;
    setState("checking");
    fetch("/api/v1/admin/session", { credentials: "include", cache: "no-store" })
      .then((response) => {
        if (active) setState(response.ok ? "authorized" : "unauthorized");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => { active = false; };
  }, [pathname]);

  if (pathname === "/admin/access" || state === "authorized") return <>{children}</>;

  return (
    <main className={styles.adminGate}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/admin" aria-label="Reevizit admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit" /><span>ADMIN</span></a>
        <p className={styles.sideLabel}>WORKSPACE</p>
        <div className={styles.sideLinks}>
          <a href="/admin">Inquiries</a><a href="/admin/catalogue">Catalogue</a>
          <a href="/admin/operations">Quotes / Projects / Invoices</a>
          <a href="/admin/finance">Finance</a><a href="/admin/finance/professionals">Professional finance</a><a href="/admin/tasks">Operations tasks</a>
          <a href="/admin/activity">Activity</a>
        </div>
        <a className={styles.sideBack} href="/">← Public site</a>
      </aside>
      <section className={styles.adminGatePanel}>
        <p className={styles.eyebrow}>REEVIZIT ADMINISTRATION</p>
        {state === "checking" ? <h1>Opening your <em>workspace.</em></h1> :
          state === "error" ? <><h1>Workspace <em>unavailable.</em></h1><p>The admin session service could not be reached. Your access controls remain in place; try again when the API is available.</p><a href="/admin">Retry workspace</a></> :
          <><h1>Your workspace is <em>ready.</em></h1><p>The live dashboard is kept here. Sign in through the separate access route to load financial records and enable administrative actions.</p><a href="/admin/access">Open admin access</a></>}
      </section>
    </main>
  );
}
