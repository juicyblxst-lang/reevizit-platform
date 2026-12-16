"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";

export default function AdminAccessPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/admin/session", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "Sign-in failed.");
      setPassword("");
      router.replace("/admin");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.authPage}>
      <a className={styles.authBrand} href="/admin"><span className={styles.brandMark}>r</span>reevizit<span> / ADMIN</span></a>
      <section className={styles.authCard}>
        <p className={styles.eyebrow}>PRIVATE WORKSPACE</p>
        <h1>Admin access.</h1>
        <p className={styles.authIntro}>Sign in with an authorized Reevizit administrator account to unlock the live workspace.</p>
        <form onSubmit={signIn}>
          <label className={styles.authField}>Email
            <input type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className={styles.authField}>Password
            <input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error && <p className={styles.errorNotice} role="alert">{error}</p>}
          <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Signing in…" : "Open workspace"}</button>
        </form>
        <p className={styles.authFoot}><a href="/admin/access/recover">Forgot your password?</a></p><p className={styles.authFoot}>Administrator permissions are verified by the API. Browser-supplied role information is never trusted.</p>
      </section>
      <a className={styles.backToSite} href="/admin">← Return to dashboard</a>
    </main>
  );
}
