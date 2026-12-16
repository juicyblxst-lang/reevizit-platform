"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../../../admin.module.css";

export default function CompleteAdminRecoveryPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get("access_token") ?? "";
    const type = params.get("type");
    if (accessToken && type === "recovery") {
      setToken(accessToken);
      window.history.replaceState(null, "", window.location.pathname);
      setReady(true);
    } else {
      setError("This recovery link is invalid or expired. Request a new password-reset email.");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password.length < 10) { setError("Choose a password with at least 10 characters."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/v1/admin/password-recovery/complete", {
        method: "POST", headers: { "content-type": "application/json" },
        credentials: "include", cache: "no-store",
        body: JSON.stringify({ access_token: token, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "Password could not be updated.");
      setDone(true);
      setTimeout(() => router.replace("/admin/access"), 1800);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Password could not be updated.");
    } finally { setBusy(false); }
  }

  return (
    <main className={styles.authPage}>
      <a className={styles.authBrand} href="/admin"><span className={styles.brandMark}>r</span>reevizit<span> / ADMIN</span></a>
      <section className={styles.authCard}>
        <p className={styles.eyebrow}>SECURE ACCOUNT RECOVERY</p>
        <h1>Choose a new password.</h1>
        <p className={styles.authIntro}>This updates the password on your existing Reevizit administrator account.</p>
        {ready && !done && <form onSubmit={submit}>
          <label className={styles.authField}>New password
            <input type="password" autoComplete="new-password" minLength={10} maxLength={256} required value={password} onChange={event => setPassword(event.target.value)} />
          </label>
          <label className={styles.authField}>Confirm new password
            <input type="password" autoComplete="new-password" minLength={10} maxLength={256} required value={confirm} onChange={event => setConfirm(event.target.value)} />
          </label>
          <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Updating…" : "Save new password"}</button>
        </form>}
        {error && <p className={styles.errorNotice} role="alert">{error}</p>}
        {done && <p role="status">Password updated. Taking you to admin sign in…</p>}
      </section>
      <a className={styles.backToSite} href="/admin/access">← Back to admin sign in</a>
    </main>
  );
}
