import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentPage } from "../../../components/content-page";

type ExchangeRate = { rate: number; source: string; observedAt: string } | null;
type PublicService = {
  id: string;
  division: "design" | "technology";
  category?: string;
  name: string;
  slug: string;
  summary: string;
  description?: string;
  deliverables?: string[];
  exclusions?: string[];
  process?: string[];
  indicativePrice?: { min: number; max: number; currency: "NGN" | "USD"; note?: string };
  packages?: Array<{ id?: string; name: string; summary: string; scope?: string[]; deliverables?: string[]; indicativePrice?: { min: number; max: number; currency: "NGN" | "USD"; note?: string } }>;
  exchangeRate?: ExchangeRate;
};

const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getPublishedService(slug: string): Promise<PublicService | null | "unavailable"> {
  if (!API_BASE_URL) return "unavailable";
  try {
    const response = await fetch(API_BASE_URL.replace(/\/$/, "") + "/api/v1/catalogue/" + encodeURIComponent(slug), { cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) return "unavailable";
    const payload = await response.json();
    return payload.service ? { ...payload.service, exchangeRate: payload.exchangeRate ?? null } : null;
  } catch {
    return "unavailable";
  }
}

function formatPrice(price: PublicService["indicativePrice"], exchangeRate: ExchangeRate, displayCurrency: "USD" | "NGN") {
  if (!price) return null;
  const convert = (value: number) => {
    if (price.currency === displayCurrency) return value;
    if (!exchangeRate?.rate) return null;
    const converted = price.currency === "USD" ? value * exchangeRate.rate : value / exchangeRate.rate;
    return displayCurrency === "NGN" ? Math.round(converted / 100) * 100 : Math.round(converted * 100) / 100;
  };
  const min = convert(price.min);
  const max = convert(price.max);
  if (min === null || max === null) {
    const prefix = price.note?.startsWith("Starting from") ? "Starting from " : "";
    return prefix + new Intl.NumberFormat(price.currency === "USD" ? "en-US" : "en-NG", { style: "currency", currency: price.currency, maximumFractionDigits: 0 }).format(price.min) + " (rate unavailable)";
  }
  const format = (value: number) => new Intl.NumberFormat(displayCurrency === "USD" ? "en-US" : "en-NG", { style: "currency", currency: displayCurrency, maximumFractionDigits: displayCurrency === "USD" ? 2 : 0 }).format(value);
  if (price.note?.startsWith("Starting from")) return "Starting from " + format(min);
  return min === max ? format(min) : format(min) + " – " + format(max);
}

function formatCommitment(price: PublicService["indicativePrice"], exchangeRate: ExchangeRate, displayCurrency: "USD" | "NGN") {
  if (!price) return null;
  const tenPercent = price.min * 0.1;
  if (price.currency === displayCurrency) {
    return new Intl.NumberFormat(displayCurrency === "USD" ? "en-US" : "en-NG", { style: "currency", currency: displayCurrency, maximumFractionDigits: displayCurrency === "USD" ? 2 : 0 }).format(displayCurrency === "NGN" ? Math.round(tenPercent / 100) * 100 : tenPercent);
  }
  if (!exchangeRate?.rate) return "rate unavailable";
  const converted = price.currency === "USD" ? tenPercent * exchangeRate.rate : tenPercent / exchangeRate.rate;
  const rounded = displayCurrency === "NGN" ? Math.round(converted / 100) * 100 : Math.round(converted * 100) / 100;
  return new Intl.NumberFormat(displayCurrency === "USD" ? "en-US" : "en-NG", { style: "currency", currency: displayCurrency, maximumFractionDigits: displayCurrency === "USD" ? 2 : 0 }).format(rounded);
}

export default async function ServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ currency?: string }>;
}) {
  const { slug } = await params;
  const { currency } = await searchParams;
  const service = await getPublishedService(slug);
  if (service === null) notFound();

  if (service === "unavailable") {
    return (
      <ContentPage eyebrow="SERVICES / TEMPORARILY UNAVAILABLE" title={<>This service is<br /><em>not available right now.</em></>} intro="The published catalogue could not be reached. Please return to the service list or send a general inquiry.">
        <div className="content-cta"><Link className="text-link" href="/services">Back to services </Link><Link className="button button-dark" href="/inquiry">Start an inquiry </Link></div>
      </ContentPage>
    );
  }

  const displayCurrency = currency === "NGN" && service.exchangeRate?.rate ? "NGN" : "USD";
  return (
    <ContentPage
      backHref="/services"
      backLabel="Back to services"
      eyebrow={"SERVICE / " + (service.category ?? service.division).toUpperCase()}
      title={<>{service.name}<br /><em>Made purposeful.</em></>}
      intro={service.summary}
    >
      <nav className="service-currency-switcher" aria-label="Display currency">
        <span className="visually-hidden">Display currency</span>
        <Link aria-current={displayCurrency === "USD" ? "true" : undefined} href={"?currency=USD"}>USD ($)</Link>
        {service.exchangeRate?.rate ? <Link aria-current={displayCurrency === "NGN" ? "true" : undefined} href={"?currency=NGN"}>NGN (₦)</Link> : null}
      </nav>
      {service.description && <p className="service-description">{service.description}</p>}
      {service.deliverables?.length ? <section className="service-detail-section"><p className="eyebrow">DELIVERABLES</p><ul>{service.deliverables.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
      {service.exclusions?.length ? <section className="service-detail-section"><p className="eyebrow">NOT INCLUDED</p><ul>{service.exclusions.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
      {service.process?.length ? <section className="service-detail-section"><p className="eyebrow">HOW IT WORKS</p><ol>{service.process.map((item, index) => <li key={index + "-" + item}>{item}</li>)}</ol></section> : null}
      {service.packages?.length ? <section className="catalogue-grid" aria-label="Published packages">{service.packages.map((item) => <article className="catalogue-card" key={item.id ?? item.name}><h2>{item.name}</h2><p>{item.summary}</p>{item.deliverables?.length ? <ul>{item.deliverables.map((line) => <li key={line}>{line}</li>)}</ul> : null}{item.indicativePrice && <small>{formatPrice(item.indicativePrice, service.exchangeRate ?? null, displayCurrency)} · 10% to start {formatCommitment(item.indicativePrice, service.exchangeRate ?? null, displayCurrency)}</small>}</article>)}</section> : null}
      {service.indicativePrice && <p className="service-price-note">{formatPrice(service.indicativePrice, service.exchangeRate ?? null, displayCurrency)} · 10% consultation commitment: {formatCommitment(service.indicativePrice, service.exchangeRate ?? null, displayCurrency)}. {service.indicativePrice.note ?? "Final pricing is confirmed during consultation."}</p>}
      <div className="content-cta"><p>Ready to discuss this service?</p>{service.indicativePrice ? <Link className="button button-dark" href={"/checkout?services=" + encodeURIComponent(service.id) + "&currency=" + displayCurrency}>Continue to consultation checkout </Link> : <button className="button button-dark catalogue-waitlist-action" type="button" disabled aria-disabled="true">Join the waitlist</button>}</div>
    </ContentPage>
  );
}
