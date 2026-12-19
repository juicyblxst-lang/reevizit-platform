import Link from "next/link";
import { formatDisplayMoney, roundDisplayPrice, consultationCommitmentFromDisplayPrice } from "@reevizit/shared";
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

function convertPrice(value: number, from: "USD" | "NGN", to: "USD" | "NGN", exchangeRate: ExchangeRate) {
  if (from === to) return value;
  if (!exchangeRate?.rate || exchangeRate.rate <= 0) return null;
  return from === "USD" ? value * exchangeRate.rate : value / exchangeRate.rate;
}

function formatPrice(price: PublicService["indicativePrice"], exchangeRate: ExchangeRate, displayCurrency: "USD" | "NGN") {
  if (!price) return null;
  const min = convertPrice(price.min, price.currency, displayCurrency, exchangeRate);
  const max = convertPrice(price.max, price.currency, displayCurrency, exchangeRate);
  if (min === null || max === null) return formatDisplayMoney(price.min, price.currency, { price: true }) + " (rate unavailable)";
  const roundedMin = roundDisplayPrice(min, displayCurrency);
  const roundedMax = roundDisplayPrice(max, displayCurrency);
  const prefix = price.note?.startsWith("Starting from") ? "Starting from " : "";
  return prefix + (roundedMin === roundedMax ? formatDisplayMoney(roundedMin, displayCurrency) : formatDisplayMoney(roundedMin, displayCurrency) + " – " + formatDisplayMoney(roundedMax, displayCurrency));
}

function formatCommitment(price: PublicService["indicativePrice"], exchangeRate: ExchangeRate, displayCurrency: "USD" | "NGN") {
  if (!price) return null;
  const displayedPrice = convertPrice(price.min, price.currency, displayCurrency, exchangeRate);
  if (displayedPrice === null) return "Rate unavailable";
  const roundedPrice = roundDisplayPrice(displayedPrice, displayCurrency);
  return formatDisplayMoney(consultationCommitmentFromDisplayPrice(roundedPrice), displayCurrency);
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
