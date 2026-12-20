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
  indicative_price_note: string | null;
  deliverables: string[];
  process: string[];
};

type Package = {
  id: string; service_id: string | null; division?: "design" | "technology" | null; discount_percent?: number | null; name: string; summary: string;
  scope: string[]; deliverables: string[]; status: "draft" | "published" | "archived" | "disabled";
  indicative_price_min: number | null; indicative_price_max: number | null;
  indicative_price_currency: "NGN" | "USD" | null; display_order: number;
};

const API_PATH = "/api/v1/admin";

async function request(path: string, init: RequestInit = {}) {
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
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [editingPackage, setEditingPackage] = useState<Package | null>(null);
  const [editingPackageOriginalDiscount, setEditingPackageOriginalDiscount] = useState(0);
  const [packageDiscountReason, setPackageDiscountReason] = useState("");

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

  async function saveServiceEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingService) return;
    setBusy(true); setError(""); setNotice("");
    const hasPrice = editingService.indicative_price_min != null || editingService.indicative_price_max != null;
    if (hasPrice && (editingService.indicative_price_min == null || editingService.indicative_price_max == null || !editingService.indicative_price_currency)) {
      setError("A price range needs both minimum and maximum values and a currency.");
      setBusy(false);
      return;
    }
    try {
      await request(`/catalogue/${encodeURIComponent(editingService.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          division: editingService.division, name: editingService.name, slug: editingService.slug,
          summary: editingService.summary, description: editingService.description,
          deliverables: editingService.deliverables, process: editingService.process,
          status: editingService.status,
          indicative_price_min: hasPrice ? editingService.indicative_price_min : null,
          indicative_price_max: hasPrice ? editingService.indicative_price_max : null,
          indicative_price_currency: hasPrice ? editingService.indicative_price_currency : null,
          indicative_price_note: editingService.indicative_price_note,
        }),
      });
      setNotice("Service changes saved.");
      setEditingService(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save service changes.");
    } finally { setBusy(false); }
  }

  async function savePackageEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPackage) return;
    setBusy(true); setError(""); setNotice("");
    const hasPrice = editingPackage.indicative_price_min != null || editingPackage.indicative_price_max != null;
    const discountChanged = Number(editingPackage.discount_percent ?? 0) !== editingPackageOriginalDiscount;
    if (discountChanged && packageDiscountReason.trim().length < 10) {
      setError("Provide a reason of at least 10 characters when changing the package discount.");
      setBusy(false);
      return;
    }
    if (hasPrice && (editingPackage.indicative_price_min == null || editingPackage.indicative_price_max == null || !editingPackage.indicative_price_currency)) {
      setError("A package price range needs both minimum and maximum values and a currency.");
      setBusy(false);
      return;
    }
    try {
      await request(`/catalogue/packages/${encodeURIComponent(editingPackage.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editingPackage.name, summary: editingPackage.summary,
          scope: editingPackage.scope, deliverables: editingPackage.deliverables,
          status: editingPackage.status, display_order: editingPackage.display_order,
          indicative_price_min: hasPrice ? editingPackage.indicative_price_min : null,
          indicative_price_max: hasPrice ? editingPackage.indicative_price_max : null,
          indicative_price_currency: hasPrice ? editingPackage.indicative_price_currency : null,
          discount_percent: editingPackage.discount_percent ?? 0,
          ...(discountChanged ? { discount_reason: packageDiscountReason.trim() } : {}),
        }),
      });
      setNotice("Package changes saved.");
      setEditingPackage(null);
      setPackageDiscountReason("");
      setEditingPackageOriginalDiscount(0);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save package changes.");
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
        <a className={styles.brand} href="/admin" aria-label="Reevizit admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit" /><span>ADMIN</span></a>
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
          {editingPackage && <section className={styles.catalogueFormCard}>
            <p className={styles.eyebrow}>EDIT PACKAGE</p><h2>{editingPackage.name}</h2>
            <form onSubmit={savePackageEdit}>
              <label className={styles.authField}>Name<input required maxLength={160} value={editingPackage.name} onChange={(event) => setEditingPackage({ ...editingPackage, name: event.target.value })} /></label>
              <label className={styles.authField}>Summary<textarea required maxLength={500} value={editingPackage.summary} onChange={(event) => setEditingPackage({ ...editingPackage, summary: event.target.value })} /></label>
              <label className={styles.authField}>Scope · one per line<textarea rows={3} value={(editingPackage.scope ?? []).join("\n")} onChange={(event) => setEditingPackage({ ...editingPackage, scope: event.target.value.split("\n").map((item) => item.trim()).filter(Boolean) })} /></label>
              <label className={styles.authField}>Deliverables · one per line<textarea rows={3} value={(editingPackage.deliverables ?? []).join("\n")} onChange={(event) => setEditingPackage({ ...editingPackage, deliverables: event.target.value.split("\n").map((item) => item.trim()).filter(Boolean) })} /></label>
              <div className={styles.priceFields}>
                <label className={styles.authField}>Minimum<input type="number" min="0" step="0.01" value={editingPackage.indicative_price_min ?? ""} onChange={(event) => setEditingPackage({ ...editingPackage, indicative_price_min: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                <label className={styles.authField}>Maximum<input type="number" min="0" step="0.01" value={editingPackage.indicative_price_max ?? ""} onChange={(event) => setEditingPackage({ ...editingPackage, indicative_price_max: event.target.value === "" ? null : Number(event.target.value) })} /></label>
              </div>
              <label className={styles.authField}>Currency<select value={editingPackage.indicative_price_currency ?? ""} onChange={(event) => setEditingPackage({ ...editingPackage, indicative_price_currency: event.target.value ? event.target.value as "NGN" | "USD" : null })}><option value="">No price range</option><option value="NGN">NGN</option><option value="USD">USD</option></select></label>
              <label className={styles.authField}>Package discount (%)<input type="number" min="0" max="100" step="0.01" value={editingPackage.discount_percent ?? 0} onChange={(event) => setEditingPackage({ ...editingPackage, discount_percent: Number(event.target.value) })} /><span>Applied only when package pricing is derived from component services. Explicit package prices remain authoritative.</span></label>
               {Number(editingPackage.discount_percent ?? 0) !== editingPackageOriginalDiscount && <label className={styles.authField}>Reason for discount change<textarea required minLength={10} maxLength={500} value={packageDiscountReason} onChange={(event) => setPackageDiscountReason(event.target.value)} placeholder="Record the commercial reason and authorization for this change." /></label>}
              <label className={styles.authField}>Display order<input type="number" min="0" max="10000" value={editingPackage.display_order} onChange={(event) => setEditingPackage({ ...editingPackage, display_order: Number(event.target.value) })} /></label>
              <label className={styles.authField}>Status<select value={editingPackage.status} onChange={(event) => setEditingPackage({ ...editingPackage, status: event.target.value as Package["status"] })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option><option value="disabled">Disabled</option></select></label>
              <div><button className={styles.primaryButton} type="submit" disabled={busy}>Save package</button><button className={styles.inlineLinkButton} type="button" onClick={() => setEditingPackage(null)}>Cancel</button></div>
            </form>
          </section>}
        {packages.some((item) => item.division) && <section className={styles.catalogueListCard}>
          <div className={styles.catalogueListHeading}><div><p className={styles.eyebrow}>DIVISION OFFERINGS</p><h2>Packages</h2></div><span>{packages.filter((item) => item.division).length} PACKAGES</span></div>
          {packages.filter((item) => item.division).map((item) => (
            <article className={styles.catalogueAdminRow} key={item.id}>
              <div><span>{item.division?.toUpperCase()} · {item.status.toUpperCase()}</span><h3>{item.name}</h3><p>{item.summary}</p><p>{item.discount_percent ? item.discount_percent + "% package discount · " : ""}{item.scope.join(" · ")}</p></div>
              <div className={styles.catalogueActions}>
                <button type="button" disabled={busy} onClick={() => { setEditingPackage(item); setEditingPackageOriginalDiscount(Number(item.discount_percent ?? 0)); setPackageDiscountReason(""); }}>Edit package</button>
                <button type="button" disabled={busy} onClick={() => void changePackageStatus(item)}>{item.status === "published" ? "Archive" : "Publish"}</button>
              </div>
            </article>
          ))}
        </section>}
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
                      <div className={styles.packageRow} key={item.id}>
                        <span>{item.name} · {item.status}</span>
                        <button type="button" disabled={busy} onClick={() => setEditingPackage(item)}>Edit</button>
                        <button type="button" disabled={busy} onClick={() => void changePackageStatus(item)}>{item.status === "published" ? "Archive" : "Publish"}</button>
                      </div>
                    ))}
                  </div>
                  <button className={styles.inlineLinkButton} type="button" onClick={() => setPackageServiceId((current) => current === service.id ? "" : service.id)}>{packageServiceId === service.id ? "Close package form" : "Add package"}</button>
                  {packageServiceId === service.id && <form className={styles.packageForm} onSubmit={createPackage}>
                    <label className={styles.authField}>Package name<input required maxLength={160} value={packageName} onChange={(event) => setPackageName(event.target.value)} /></label>
                    <label className={styles.authField}>Summary<textarea required maxLength={500} rows={2} value={packageSummary} onChange={(event) => setPackageSummary(event.target.value)} /></label>
                    <label className={styles.authField}>Scope · one item per line<textarea rows={3} value={packageScope} onChange={(event) => setPackageScope(event.target.value)} /></label>
                    <button className={styles.noteButton} type="submit" disabled={busy}>{busy ? "Saving…" : "Save package draft"}</button>
                  </form>}
                {editingService?.id === service.id && <form className={styles.packageForm} onSubmit={saveServiceEdit}>
                  <p className={styles.eyebrow}>EDIT SERVICE</p>
                  <label className={styles.authField}>Division<select value={editingService.division} onChange={(event) => setEditingService({ ...editingService, division: event.target.value as "design" | "technology" })}><option value="design">Design</option><option value="technology">Technology</option></select></label>
                  <label className={styles.authField}>Name<input required maxLength={160} value={editingService.name} onChange={(event) => setEditingService({ ...editingService, name: event.target.value })} /></label>
                  <label className={styles.authField}>Slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={160} value={editingService.slug} onChange={(event) => setEditingService({ ...editingService, slug: event.target.value })} /></label>
                  <label className={styles.authField}>Summary<textarea required maxLength={500} value={editingService.summary} onChange={(event) => setEditingService({ ...editingService, summary: event.target.value })} /></label>
                  <label className={styles.authField}>Description<textarea maxLength={10000} rows={4} value={editingService.description ?? ""} onChange={(event) => setEditingService({ ...editingService, description: event.target.value || null })} /></label>
                  <label className={styles.authField}>Deliverables · one per line<textarea rows={3} value={(editingService.deliverables ?? []).join("\n")} onChange={(event) => setEditingService({ ...editingService, deliverables: event.target.value.split("\n").map((item) => item.trim()).filter(Boolean) })} /></label>
                  <label className={styles.authField}>Process · one per line<textarea rows={3} value={(editingService.process ?? []).join("\n")} onChange={(event) => setEditingService({ ...editingService, process: event.target.value.split("\n").map((item) => item.trim()).filter(Boolean) })} /></label>
                  <div className={styles.priceFields}>
                    <label className={styles.authField}>Minimum<input type="number" min="0" step="0.01" value={editingService.indicative_price_min ?? ""} onChange={(event) => setEditingService({ ...editingService, indicative_price_min: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                    <label className={styles.authField}>Maximum<input type="number" min="0" step="0.01" value={editingService.indicative_price_max ?? ""} onChange={(event) => setEditingService({ ...editingService, indicative_price_max: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                  </div>
                  <label className={styles.authField}>Currency<select value={editingService.indicative_price_currency ?? ""} onChange={(event) => setEditingService({ ...editingService, indicative_price_currency: event.target.value ? event.target.value as "NGN" | "USD" : null })}><option value="">No price range</option><option value="NGN">NGN</option><option value="USD">USD</option></select></label>
                  <label className={styles.authField}>Price note<input maxLength={300} value={editingService.indicative_price_note ?? ""} onChange={(event) => setEditingService({ ...editingService, indicative_price_note: event.target.value || null })} /></label>
                  <label className={styles.authField}>Status<select value={editingService.status} onChange={(event) => setEditingService({ ...editingService, status: event.target.value as Service["status"] })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option><option value="disabled">Disabled</option></select></label>
                  <div className={styles.catalogueActions}><button className={styles.noteButton} type="submit" disabled={busy}>Save service</button><button className={styles.inlineLinkButton} type="button" onClick={() => setEditingService(null)}>Cancel</button></div>
                </form>}
                </div>
                <div className={styles.catalogueActions}>
                  <button type="button" disabled={busy} onClick={() => setEditingService(service)}>Edit service</button>
                  <button type="button" disabled={busy} onClick={() => void changeStatus(service)}>{service.status === "published" ? "Archive" : "Publish"}</button>
                </div>
              </article>
            ))}
          </section>
        </div>
      </section>
    </main>
  );
}
