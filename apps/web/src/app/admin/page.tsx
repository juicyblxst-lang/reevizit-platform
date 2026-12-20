"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "./admin.module.css";

type Inquiry = {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  submitted_at: string;
};

type InquiryDetail = {
  inquiry: Inquiry & { brief: string; created_at: string; updated_at: string };
  services: Array<{ service_id: string; service_name_snapshot: string; service_slug_snapshot: string; service_price_min_snapshot: number | null; service_price_max_snapshot: number | null; service_currency_snapshot: string | null }>;
  packages: Array<{ package_id: string; package_name_snapshot: string; package_summary_snapshot: string; package_price_snapshot: number | null; package_currency_snapshot: string | null }>;
  consultation: null | {
    id: string; reference: string; client_brief: string | null;
    starting_value_ngn: number | null; commitment_fee_ngn: number | null;
    payment_status: string; credit_status: string; paid_at: string | null;
    pricing_snapshot: {
      currency?: string; starting_value_ngn?: number; commitment_fee_ngn?: number;
      services?: Array<{ id: string; name: string; amount_ngn: number }>;
      packages?: Array<{ id: string; name: string; amount_ngn: number; pricing_source?: string }>;
    };
  };
  activity: Array<{ id: string; event_type: string; from_status: string | null; to_status: string | null; note: string | null; created_at: string }>;
};

type AdminUser = { id: string; email: string };

const API_PATH = "/api/v1/admin";

async function apiRequest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${API_PATH}${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: { "content-type": "application/json", ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message ?? "The request could not be completed.";
    throw new Error(message);
  }
  return payload;
}

function prettyStatus(status: string) {
  return status.replaceAll("_", " ");
}

export default function AdminPage() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [selected, setSelected] = useState<InquiryDetail | null>(null);
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [nextStatus, setNextStatus] = useState("");

  const loadInquiries = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page), limit: "20" });
    if (status !== "all") query.set("status", status);
    const result = await apiRequest(`/inquiries?${query.toString()}`);
    setInquiries(result.inquiries ?? []);
    setTotal(result.pagination?.total ?? null);
  }, [page, status]);

  const checkSession = useCallback(async () => {
    try {
      const result = await apiRequest("/session");
      setUser(result.user);
      setError("");
    } catch (cause) {
      setUser(null);
      setError(cause instanceof Error ? cause.message : "Admin API is unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void checkSession(); }, [checkSession]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError("");
    void loadInquiries().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Unable to load inquiries.");
    }).finally(() => setLoading(false));
  }, [user, loadInquiries]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest("/session", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setUser(result.user);
      setPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await apiRequest("/session", { method: "DELETE" });
    } catch {
      // Local UI is cleared even if the remote sign-out endpoint is unavailable.
    } finally {
      setUser(null);
      setInquiries([]);
      setSelected(null);
      setBusy(false);
    }
  }

  async function openInquiry(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(`/inquiries/${encodeURIComponent(id)}`);
      setSelected(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load inquiry.");
    } finally {
      setBusy(false);
    }
  }

  async function updateInquiryStatus() {
    if (!selected || !nextStatus) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/inquiries/${encodeURIComponent(selected.inquiry.id)}/status`, {
        method: "POST",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNextStatus("");
      const [detail] = await Promise.all([
        apiRequest(`/inquiries/${encodeURIComponent(selected.inquiry.id)}`),
        loadInquiries(),
      ]);
      setSelected(detail);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update inquiry.");
    } finally {
      setBusy(false);
    }
  }

  async function addInternalNote() {
    if (!selected || !note.trim()) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/inquiries/${encodeURIComponent(selected.inquiry.id)}/notes`, {
        method: "POST",
        body: JSON.stringify({ note }),
      });
      setNote("");
      const detail = await apiRequest(`/inquiries/${encodeURIComponent(selected.inquiry.id)}`);
      setSelected(detail);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save note.");
    } finally {
      setBusy(false);
    }
  }

  const pageCount = total === null ? null : Math.max(1, Math.ceil(total / 20));

  if (loading && !user) {
    return <main className={styles.authPage}><p>Checking admin session…</p></main>;
  }

  if (!user) {
    return (
      <main className={styles.authPage}>
        <a className={styles.authBrand} href="/"><span className={styles.brandMark}>r</span>reevizit<span> / ADMIN</span></a>
        <section className={styles.authCard}>
          <p className={styles.eyebrow}>PRIVATE WORKSPACE</p>
          <h1>Admin sign in.</h1>
          <p className={styles.authIntro}>Use an authorized Reevizit administrator account.</p>
          <form onSubmit={signIn}>
            <label className={styles.authField}>Email
              <input type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className={styles.authField}>Password
              <input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error && <p className={styles.errorNotice} role="alert">{error}</p>}
            <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <p className={styles.authFoot}>Administrator access is verified by the API. Browser-supplied role information is never trusted.</p>
        </section>
        <a className={styles.backToSite} href="/">← Return to public site</a>
      </main>
    );
  }

  return (
    <main className={styles.dashboard}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/admin" aria-label="Reevizit admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit" /><span>ADMIN</span></a>
        <p className={styles.sideLabel}>WORKSPACE</p>
        <div className={styles.activeNav}>Inquiries <span>01</span></div>
        <div className={styles.sideLinks}><a href="/admin/catalogue">Catalogue</a><a href="/admin/operations">Quotes / Projects / Invoices</a><a href="/admin/finance">Finance</a><a href="/admin/documents">Documents</a><a href="/admin/tasks">Operations tasks</a><a href="/admin/activity">Activity</a></div>
        <div className={styles.sideAccount}>
          <span>{user.email}</span>
          <button type="button" onClick={signOut} disabled={busy}>Sign out</button>
        </div>
      </aside>

      <section className={styles.main}>
        <header className={styles.topbar}>
          <span>ADMINISTRATION / INQUIRIES</span>
          <nav aria-label="Admin workspaces"><a href="/admin/operations">Commercial operations</a><a href="/admin/finance">Finance</a></nav>
          <span className={styles.access}>AUTHORIZED SESSION</span>
        </header>
        <div className={styles.pageIntro}>
          <div><p className={styles.eyebrow}>REEVIZIT OPERATIONS</p><h1>Inquiries <em>inbox.</em></h1><p>Review project requests and follow up with each client.</p></div>
          <span className={styles.totalCount}>{total === null ? "—" : total} TOTAL REQUESTS</span>
        </div>

        {error && <p className={styles.errorNotice} role="alert">{error}</p>}
        <div className={styles.toolbar}>
          <label>STATUS
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); setSelected(null); }}>
              <option value="all">All inquiries</option>
              <option value="pending_review">Pending review</option>
              <option value="approved">Approved</option>
              <option value="declined">Declined</option>
              <option value="converted">Converted</option>
              <option value="closed">Closed</option>
            </select>
          </label>
          <span>{loading ? "UPDATING…" : "LIVE DATABASE RECORDS"}</span>
        </div>

        <div className={styles.inboxLayout}>
          <section className={styles.inquiryList} aria-label="Inquiry list">
            {loading && <p className={styles.emptyState}>Loading inquiries…</p>}
            {!loading && inquiries.length === 0 && <p className={styles.emptyState}>No inquiries found for this filter.</p>}
            {!loading && inquiries.map((item) => (
              <button type="button" key={item.id} className={selected?.inquiry.id === item.id ? styles.inquirySelected : styles.inquiryRow} onClick={() => void openInquiry(item.id)}>
                <span className={styles.inquiryRowTop}><strong>{item.name}</strong><small>{prettyStatus(item.status)}</small></span>
                <span className={styles.inquiryMeta}>{item.reference} · {new Date(item.submitted_at).toLocaleDateString()}</span>
                <span className={styles.inquiryEmail}>{item.email}</span>
              </button>
            ))}
            <div className={styles.pagination}>
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
              <span>Page {page}{pageCount ? ` of ${pageCount}` : ""}</span>
              <button type="button" disabled={loading || (pageCount !== null && page >= pageCount) || inquiries.length < 20} onClick={() => setPage((value) => value + 1)}>Next</button>
            </div>
          </section>

          <section className={styles.detailPanel} aria-live="polite">
            {!selected && <div className={styles.detailPlaceholder}><span>↖</span><h2>Select an inquiry</h2><p>Client details, project brief and service selections will appear here.</p></div>}
            {selected && <div>
              <p className={styles.eyebrow}>{selected.inquiry.reference}</p>
              <div className={styles.detailTitle}><h2>{selected.inquiry.name}</h2><span>{prettyStatus(selected.inquiry.status)}</span></div>
              <div className={styles.detailContact}><a href={`mailto:${selected.inquiry.email}`}>{selected.inquiry.email}</a>{selected.inquiry.phone && <a href={`tel:${selected.inquiry.phone}`}>{selected.inquiry.phone}</a>}</div>
              <div className={styles.detailSection}><h3>PROJECT BRIEF</h3><p>{selected.inquiry.brief}</p></div>
              <div className={styles.detailSection}><h3>SELECTED SERVICES</h3>{selected.services.length ? <ul>{selected.services.map((service) => <li key={service.service_id}>{service.service_name_snapshot}{service.service_price_min_snapshot != null && service.service_currency_snapshot ? " · " + service.service_currency_snapshot + " " + Number(service.service_price_min_snapshot).toLocaleString() + (service.service_price_max_snapshot != null && Number(service.service_price_max_snapshot) !== Number(service.service_price_min_snapshot) ? "–" + Number(service.service_price_max_snapshot).toLocaleString() : "") : " · No catalogue price snapshot"}</li>)}</ul> : <p>No services selected.</p>}</div>
              {selected.packages?.length > 0 && <div className={styles.detailSection}><h3>SELECTED PACKAGES</h3><ul>{selected.packages.map((item) => <li key={item.package_id}>{item.package_name_snapshot}{item.package_price_snapshot != null && item.package_currency_snapshot ? " · " + item.package_currency_snapshot + " " + item.package_price_snapshot : ""}</li>)}</ul></div>}
              {selected.consultation && <div className={styles.detailSection}>
                <h3>PAID CONSULTATION · {selected.consultation.reference}</h3>
                <p>Payment: {prettyStatus(selected.consultation.payment_status)} · Project credit: {prettyStatus(selected.consultation.credit_status)}</p>
                {selected.consultation.paid_at && <p>Paid {new Date(selected.consultation.paid_at).toLocaleString()}</p>}
                <p>Starting value: NGN {Number(selected.consultation.pricing_snapshot?.starting_value_ngn ?? selected.consultation.starting_value_ngn ?? 0).toLocaleString()}</p>
                <p>10% commitment: NGN {Number(selected.consultation.pricing_snapshot?.commitment_fee_ngn ?? selected.consultation.commitment_fee_ngn ?? 0).toLocaleString()}</p>
                {selected.consultation.pricing_snapshot?.services?.map((item) => <p key={item.id}>Service · {item.name} · NGN {Number(item.amount_ngn).toLocaleString()}</p>)}
                {selected.consultation.pricing_snapshot?.packages?.map((item) => <p key={item.id}>Package · {item.name} · NGN {Number(item.amount_ngn).toLocaleString()}</p>)}
              </div>}
              <div className={styles.detailSection}>
                <h3>REVIEW ACTION</h3>
                <div className={styles.reviewControls}>
                  <select aria-label="New inquiry status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
                    <option value="">Choose next status</option>
                    {selected.inquiry.status === "pending_review" && <><option value="approved">Approve</option><option value="declined">Decline</option></>}
                    {selected.inquiry.status === "approved" && <><option value="converted">Converted</option><option value="closed">Close</option></>}
                    {selected.inquiry.status === "declined" && <option value="closed">Close</option>}
                    {selected.inquiry.status === "converted" && <option value="closed">Close</option>}
                  </select>
                  <button type="button" disabled={busy || !nextStatus} onClick={() => void updateInquiryStatus()}>Save status</button>
                </div>
              </div>
              <div className={styles.detailSection}>
                <h3>INTERNAL NOTE</h3>
                <textarea aria-label="Internal note" maxLength={2000} rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add an internal note for the team" />
                <button className={styles.noteButton} type="button" disabled={busy || !note.trim()} onClick={() => void addInternalNote()}>Add note</button>
              </div>
              <div className={styles.detailSection}><h3>ACTIVITY</h3>{selected.activity.map((event) => <p className={styles.activityItem} key={event.id}>{event.event_type.replaceAll("_", " ")} · {new Date(event.created_at).toLocaleString()}{event.to_status ? ` · ${prettyStatus(event.to_status)}` : ""}{event.note ? ` — ${event.note}` : ""}</p>)}</div>
            </div>}
          </section>
        </div>
      </section>
    </main>
  );
}
