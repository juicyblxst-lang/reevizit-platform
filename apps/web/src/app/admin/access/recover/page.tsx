"use client";

import { FormEvent, useState } from "react";
import styles from "../../admin.module.css";

export default function AdminPasswordRecoveryPage() {
  const [email, setEmail] = useState("juicyblxst@gmail.com");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setSent(false);
    try {
      const response = await fetch("/api/v1/admin/password-recovery", {
        method: "POST", headers: { "content-type": "application/json" },
        credentials: "include", cache: "no-store",
        body: JSON.stringify({ email }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "Recovery email could not be sent.");
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Recovery email could not be sent.");
    } finally { setBusy(false); }
  }

  return (
    <main className={styles.authPage}>
      <a className={styles.authBrand} href="/admin"><span className={styles.brandMark}>r</span>reevizit<span> / ADMIN</span></a>
      <section className={styles.authCard}>
        <p className={styles.eyebrow}>ACCOUNT RECOVERY</p>
        <h1>Reset your password.</h1>
        <p className={styles.authIntro}>Enter your administrator email. We’ll send a secure link to set a new password for your existing account.</p>
        <form onSubmit={submit}>
          <label className={styles.authField}>Administrator email
            <input type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          {error && <p className={styles.errorNotice} role="alert">{error}</p>}
          {sent && <p role="status">If this address belongs to an administrator, a recovery email has been sent. Check your inbox and spam folder.</p>}
          <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Sending…" : "Send recovery email"}</button>
        </form>
      </section>
      <a className={styles.backToSite} href="/admin/access">← Back to admin sign in</a>
    </main>
  );
}
