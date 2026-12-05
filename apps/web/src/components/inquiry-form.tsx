"use client";

import { useEffect, useState } from "react";

type PublicService = {
  id: string;
  division: "design" | "technology";
  name: string;
  slug: string;
  summary: string;
};

type FormErrors = Record<string, string>;

const API_BASE_URL = "";

export function InquiryForm({ initialServiceId, initialServiceIds = [], initialPackageIds = [] }: { initialServiceId?: string; initialServiceIds?: string[]; initialPackageIds?: string[] }) {
  const [services, setServices] = useState<PublicService[]>([]);
  const [packages, setPackages] = useState<Array<{ id: string; name: string; includedServices: Array<{ id: string }> }>>([]);
  const [packageIds, setPackageIds] = useState<string[]>([]);
  const [catalogueState, setCatalogueState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [brief, setBrief] = useState("");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const initialServiceIdsKey = initialServiceIds.join(",");
  const initialPackageIdsKey = initialPackageIds.join(",");

  useEffect(() => {
    let active = true;
    async function loadCatalogue() {
      try {
        const response = await fetch(`/api/v1/catalogue`, { cache: "no-store" });
        if (!response.ok) throw new Error("Catalogue unavailable");
        const payload = await response.json();
        const nextServices = Array.isArray(payload.services) ? payload.services : [];
        const nextPackages = Array.isArray(payload.packages) ? payload.packages : [];
        if (active) {
          setPackages(nextPackages);
          const requestedPackageIds = initialPackageIdsKey.split(",").filter(Boolean);
          setPackageIds(requestedPackageIds.filter((id) => nextPackages.some((item: { id: string }) => item.id === id)));
          setServices(nextServices.filter((item: PublicService) =>
            item && typeof item.id === "string" &&
            (item.division === "design" || item.division === "technology") &&
            typeof item.name === "string" && typeof item.summary === "string"
          ));
          setCatalogueState("ready");
          const requestedIds = [...new Set([...(initialServiceId ? [initialServiceId] : []), ...initialServiceIdsKey.split(",").filter(Boolean)])];
          setServiceIds(requestedIds.filter((id) => nextServices.some((item: PublicService) => item.id === id)));
        }
      } catch {
        if (active) setCatalogueState("unavailable");
      }
    }
    loadCatalogue();
    return () => { active = false; };
  }, [initialServiceId, initialServiceIdsKey, initialPackageIdsKey]);

  function toggleService(id: string) {
    const nextIds = serviceIds.includes(id)
      ? serviceIds.filter((item) => item !== id)
      : serviceIds.length < 20 ? [...serviceIds, id] : serviceIds;
    setServiceIds(nextIds);
    setPackageIds((current) => current.filter((packageId) => {
      const selectedPackage = packages.find((item) => item.id === packageId);
      return selectedPackage && selectedPackage.includedServices.every((service) => nextIds.includes(service.id));
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setErrors({});
    setSubmitting(true);
    try {
      const response = await fetch(`/api/v1/inquiries`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, phone, brief, serviceIds, packageIds }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 422 && payload.errors) {
        setErrors(payload.errors);
        setNotice("Please review the highlighted fields.");
        return;
      }
      if (response.status !== 201 || typeof payload.inquiry?.reference !== "string") {
        setNotice("We couldn't submit your inquiry right now. Your details have not been recorded. Please try again later.");
        return;
      }
      setNotice(`Your inquiry was received. Reference: ${payload.inquiry.reference}.`);
      setName("");
      setEmail("");
      setPhone("");
      setBrief("");
      setServiceIds([]);
      setPackageIds([]);
    } catch {
      setNotice("We couldn't reach the inquiry service. Your details have not been recorded. Please try again later.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="inquiry-form" onSubmit={handleSubmit}>
      <div className="inquiry-form-heading">
        <div><p className="eyebrow">YOUR PROJECT</p><h2>Tell us what you're building.</h2></div>
        <p>Fields marked * are required.</p>
      </div>
      <div className="form-grid">
        <label className="form-field">
          <span>Name *</span>
          <input autoComplete="name" name="name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={120} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "inquiry-name-error" : undefined} />
          {errors.name && <small id="inquiry-name-error">{errors.name}</small>}
        </label>
        <label className="form-field">
          <span>Email *</span>
          <input autoComplete="email" inputMode="email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "inquiry-email-error" : undefined} />
          {errors.email && <small id="inquiry-email-error">{errors.email}</small>}
        </label>
        <label className="form-field form-field-wide">
          <span>Phone <em>(optional)</em></span>
          <input autoComplete="tel" name="phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={32} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "inquiry-phone-error" : undefined} />
          {errors.phone && <small id="inquiry-phone-error">{errors.phone}</small>}
        </label>
      </div>
      <fieldset className="service-choice">
        <legend>Which services are you interested in? <em>(optional; select more than one)</em></legend>
        {catalogueState === "loading" && <p className="form-help">Loading published services…</p>}
        {catalogueState === "unavailable" && <p className="form-help">The live service catalogue is not connected yet. You can still describe the work in your brief.</p>}
        {catalogueState === "ready" && services.length === 0 && <p className="form-help">No services are currently published. Describe what you need in your brief.</p>}
        {services.length > 0 && <div className="service-options">
          {services.map((service) => (
            <label className="service-option" key={service.id}>
              <input type="checkbox" checked={serviceIds.includes(service.id)} onChange={() => toggleService(service.id)} />
              <span><strong>{service.name}</strong><small>{service.division === "design" ? "Design" : "Technology"} · {service.summary}</small></span>
            </label>
          ))}
        </div>}
        {packageIds.length > 0 && <p className="form-help">Selected package: {packages.filter((item) => packageIds.includes(item.id)).map((item) => item.name).join(", ")}</p>}
        {errors.serviceIds && <small>{errors.serviceIds}</small>}
        {errors.packageIds && <small>{errors.packageIds}</small>}
      </fieldset>
      <label className="form-field">
        <span>Project brief *</span>
        <textarea name="brief" value={brief} onChange={(event) => setBrief(event.target.value)} required minLength={20} maxLength={5000} rows={7} aria-invalid={Boolean(errors.brief)} aria-describedby={errors.brief ? "inquiry-brief-error" : "inquiry-brief-help"} />
        <small id="inquiry-brief-help">Share the problem, the outcome you want and any important context. 20–5,000 characters.</small>
        {errors.brief && <small id="inquiry-brief-error">{errors.brief}</small>}
      </label>
      <div className="inquiry-form-bottom">
        <p>Submitting an inquiry does not create a project, quote, invoice or payment obligation. Our team reviews each request first.</p>
        <button className="button button-dark" type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Send inquiry"} <span aria-hidden="true">↗</span></button>
      </div>
      {notice && <p className="inquiry-form-notice" role="status" aria-live="polite">{notice}</p>}
    </form>
  );
}
