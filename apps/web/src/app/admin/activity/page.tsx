"use client";

import { useEffect, useState } from "react";
import styles from "../admin.module.css";

type Event = {
  id: string;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");

export default function AdminActivityPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      if (!API_BASE) throw new Error("The admin API URL is not configured for this website.");
      const response = await fetch(`${API_BASE}/api/v1/admin/activity?limit=50`, {
        credentials: "include", cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load activity.");
      setEvents(payload.events ?? []);
    }
    void load().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to load activity."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className={styles.dashboard}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/admin">REEVIZIT<span> / ADMIN</span></a>
        <p className={styles.sideLabel}>WORKSPACE</p>
        <a className={styles.sideNavLink} href="/admin">Inquiries</a>
        <a className={styles.sideNavLink} href="/admin/catalogue">Catalogue</a>
        <div className={styles.activeNav}>Activity <span>03</span></div>
        <a className={styles.sideBack} href="/">← Public site</a>
      </aside>
      <section className={styles.main}>
        <header className={styles.topbar}><span>ADMINISTRATION / ACTIVITY</span><a href="/admin">BACK TO INQUIRIES</a></header>
        <div className={styles.pageIntro}><div><p className={styles.eyebrow}>SYSTEM RECORD</p><h1>Activity <em>log.</em></h1><p>Administrative actions recorded in Reevizit's append-only audit log.</p></div><span className={styles.totalCount}>{events.length} RECENT EVENTS</span></div>
        {error && <p className={styles.errorNotice} role="alert">{error}</p>}
        <section className={styles.activityList} aria-label="Administrative activity">
          {loading && <p className={styles.emptyState}>Loading activity…</p>}
          {!loading && !error && events.length === 0 && <p className={styles.emptyState}>No administrative events have been recorded yet.</p>}
          {events.map((event) => (
            <article className={styles.activityRow} key={event.id}>
              <div><span>{event.entity_type.toUpperCase()} · {event.entity_id ?? "NO ENTITY ID"}</span><h2>{event.action.replaceAll(".", " ").replaceAll("_", " ")}</h2><p>{Object.keys(event.metadata ?? {}).length ? JSON.stringify(event.metadata) : "No additional metadata"}</p></div>
              <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time>
            </article>
          ))}
        </section>
      </section>
    </main>
  );
}
