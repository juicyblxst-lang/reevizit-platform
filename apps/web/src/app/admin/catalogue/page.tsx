"use client";

import { FormEvent, useEffect, useState } from "react";
import styles from "../admin.module.css";

type Service = {
  id: string;
  division: "design" | "technology";
  name: string;
  slug: string;
  summary: string;
  description: string | null;
  status: "draft" | "published" | "archived" | "disabled";
  indicative_price_min: number | null;
  indicative_price_max: number | null;
  indicative_price_currency: "NGN" | "USD" | null;
};

type Package = { id: string; service_id: string; name: string; status: string };

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
const API_PATH = `${API_BASE}/api/v1/admin`;

async function request(path: string, init: RequestInit = {}) {
  if (!API_BASE) throw new Error("The API URL is not configured for this website.");
  const response = await fetch(`${API_PATH}${path}`, {
    ...init, credentials: "include", cache: "no-store",
    headers: { "content-type": "application/json", ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message ?? "The request could not be completed.");
  return payload;
}

export default function AdminCataloguePage() {
  const [services, setServices] = useState<Service[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [division, setDivision] = useState<"design" | "technology">("design");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [currency, setCurrency] = useState<"NGN" | "USD">("NGN");
  const [packageServiceId, setPackageServiceId] = useState("");
  const [packageName, setPackageName] = useState("");
  const [packageSummary, setPackageSummary] = useState("");
  const [packageScope, setPackageScope] = useState("");

  async function load() {
    const result = await request("/catalogue");
    setServices(result.services ?? []);
    setPackages(result.packages ?? []);
  }

  useEffect(() => {
    void load().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to load catalogue."))
      .finally(() => setLoading(false));
  }, []);

  async function createService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const hasPrice = priceMin !== "" || priceMax !== "";
    if (hasPrice && (!priceMin || !priceMax)) {
      setError("Enter both ends of the indicative price range, or leave both empty.");
      setBusy(false);
      return;
    }
    try {
      await request("/catalogue", {
        method: "POST",
        body: JSON.stringify({
          division, name, slug, summary, description: description || null,
          ...(hasPrice ? { indicative_price_min: Number(priceMin), indicative_price_max: Number(priceMax), indicative_price_currency: currency } : {}),
        }),
      });
      setName(""); setSlug(""); setSummary(""); setDescription(""); setPriceMin(""); setPriceMax("");
      setNotice("Service saved as a draft.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create service.");
    } finally { setBusy(false); }
  }

  async function createPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!packageServiceId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/catalogue/${encodeURIComponent(packageServiceId)}/packages`, {
        method: "POST",
        body: JSON.stringify({
          name: packageName,
          summary: packageSummary,
          scope: packageScope.split("\n").map((item) => item.trim()).filter(Boolean),
          deliverables: [],
        }),
      });
      setPackageName(""); setPackageSummary(""); setPackageScope("");
      setNotice("Package saved as a draft.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create package.");
    } finally { setBusy(false); }
  }

  async function changePackageStatus(item: Package) {
    const next = item.status === "published" ? "archived" : "published";
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/catalogue/packages/${encodeURIComponent(item.id)}`, {
        method: "PATCH", body: JSON.stringify({ status: next }),
      });
      setNotice(`Package ${item.name} is now ${next}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update package.");
    } finally { setBusy(false); }
  }

  async function changeStatus(service: Service) {
    const next = service.status === "published" ? "archived" : "published";
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/catalogue/${encodeURIComponent(service.id)}`, {
        method: "PATCH", body: JSON.stringify({ status: next }),
      });
      setNotice(`${service.name} is now ${next}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update service.");
    } finally { setBusy(false); }
  }

  return (
    <main className={styles.dashboard}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/admin">REEVIZIT<span> / ADMIN</span></a>
        <p className={styles.sideLabel}>WORKSPACE</p>
        <a className={styles.sideNavLink} href="/admin">Inquiries</a>
        <div className={styles.activeNav}>Catalogue <span>02</span></div>
        <a className={styles.sideNavLink} href="/admin/activity">Activity</a>
        <a className={styles.sideBack} href="/">← Public site</a>
      </aside>
      <section className={styles.main}>
        <header className={styles.topbar}><span>ADMINISTRATION / CATALOGUE</span><a href="/admin">BACK TO INQUIRIES</a></header>
        <div className={styles.pageIntro}><div><p className={styles.eyebrow}>SERVICE MANAGEMENT</p><h1>Catalogue <em>control.</em></h1><p>Manage service records and what is visible on the public website.</p></div><span className={styles.totalCount}>{services.length} SERVICES</span></div>
        {error && <p className={styles.errorNotice} role="alert">{error}</p>}
        {notice && <p className={styles.successNotice} role="status">{notice}</p>}
        <div className={styles.catalogueAdminGrid}>
          <section className={styles.catalogueFormCard}>
            <p className={styles.eyebrow}>NEW RECORD</p><h2>Add a service</h2>
            <form onSubmit={createService}>
              <label className={styles.authField}>Division
                <select value={division} onChange={(event) => setDivision(event.target.value as "design" | "technology")}><option value="design">Design</option><option value="technology">Technology</option></select>
              </label>
              <label className={styles.authField}>Service name<input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label className={styles.authField}>URL slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={160} value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="brand-identity" /></label>
              <label className={styles.authField}>Short summary<textarea required maxLength={500} rows={3} value={summary} onChange={(event) => setSummary(event.target.value)} /></label>
              <label className={styles.authField}>Full description <span>OPTIONAL</span><textarea maxLength={10000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
              <div className={styles.priceFields}>
                <label className={styles.authField}>Indicative minimum<input inputMode="decimal" type="number" min="0" step="0.01" value={priceMin} onChange={(event) => setPriceMin(event.target.value)} /></label>
                <label className={styles.authField}>Indicative maximum<input inputMode="decimal" type="number" min="0" step="0.01" value={priceMax} onChange={(event) => setPriceMax(event.target.value)} /></label>
              </div>
              <label className={styles.authField}>Currency<select value={currency} onChange={(event) => setCurrency(event.target.value as "NGN" | "USD")}><option value="NGN">NGN</option><option value="USD">USD</option></select></label>
              <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Saving…" : "Save as draft"}</button>
            </form>
          </section>
          <section className={styles.catalogueListCard}>
            <div className={styles.catalogueListHeading}><div><p className={styles.eyebrow}>DATABASE RECORDS</p><h2>Services</h2></div><span>{packages.length} PACKAGES</span></div>
            {loading && <p className={styles.emptyState}>Loading catalogue…</p>}
            {!loading && services.length === 0 && <p className={styles.emptyState}>No services exist yet. Add a service to create the first real record.</p>}
            {services.map((service) => (
              <article className={styles.catalogueAdminRow} key={service.id}>
                <div><span>{service.division.toUpperCase()} · {service.status.toUpperCase()}</span><h3>{service.name}</h3><p>/{service.slug} · {service.summary}</p>
                  <div className={styles.packageRows}>
                    {packages.filter((item) => item.service_id === service.id).map((item) => (
                      <div className={styles.packageRow} key={item.id}><span>{item.name} · {item.status}</span><button type="button" disabled={busy} onClick={() => void changePackageStatus(item)}>{item.status === "published" ? "Archive" : "Publish"}</button></div>
                    ))}
                  </div>
                  <button className={styles.inlineLinkButton} type="button" onClick={() => setPackageServiceId((current) => current === service.id ? "" : service.id)}>{packageServiceId === service.id ? "Close package form" : "Add package"}</button>
                  {packageServiceId === service.id && <form className={styles.packageForm} onSubmit={createPackage}>
                    <label className={styles.authField}>Package name<input required maxLength={160} value={packageName} onChange={(event) => setPackageName(event.target.value)} /></label>
                    <label className={styles.authField}>Summary<textarea required maxLength={500} rows={2} value={packageSummary} onChange={(event) => setPackageSummary(event.target.value)} /></label>
                    <label className={styles.authField}>Scope · one item per line<textarea rows={3} value={packageScope} onChange={(event) => setPackageScope(event.target.value)} /></label>
                    <button className={styles.noteButton} type="submit" disabled={busy}>{busy ? "Saving…" : "Save package draft"}</button>
                  </form>}
                </div>
                <button type="button" disabled={busy} onClick={() => void changeStatus(service)}>{service.status === "published" ? "Archive" : "Publish"}</button>
              </article>
            ))}
          </section>
        </div>
      </section>
    </main>
  );
}
