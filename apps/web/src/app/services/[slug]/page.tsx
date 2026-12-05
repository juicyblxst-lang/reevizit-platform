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

function formatPrice(price: PublicService["indicativePrice"], exchangeRate: ExchangeRate) {
  if (!price) return null;
  const usd = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  if (price.min !== price.max) {
    const symbol = price.currency === "NGN" ? "₦" : "$";
    return symbol + usd.format(price.min) + " – " + symbol + usd.format(price.max);
  }
  if (price.currency === "USD" && price.min === price.max) {
    const naira = exchangeRate ? " · ₦" + new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.round((price.min * exchangeRate.rate) / 100) * 100) : " · NGN rate unavailable";
    return "$" + usd.format(price.min) + naira;
  }
  const symbol = price.currency === "NGN" ? "₦" : "$";
  return symbol + usd.format(price.min) + " – " + symbol + usd.format(price.max);
}

export default async function ServicePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = await getPublishedService(slug);
  if (service === null) notFound();

  if (service === "unavailable") {
    return (
      <ContentPage eyebrow="SERVICES / TEMPORARILY UNAVAILABLE" title={<>This service is<br /><em>not available right now.</em></>} intro="The published catalogue could not be reached. Please return to the service list or send a general inquiry.">
        <div className="content-cta"><Link className="text-link" href="/services">Back to services <span aria-hidden="true">↗</span></Link><Link className="button button-dark" href="/inquiry">Start an inquiry <span aria-hidden="true">↗</span></Link></div>
      </ContentPage>
    );
  }

  return (
    <ContentPage
      eyebrow={"SERVICE / " + (service.category ?? service.division).toUpperCase()}
      title={<>{service.name}<br /><em>Made purposeful.</em></>}
      intro={service.summary}
    >
      {service.description && <p className="service-description">{service.description}</p>}
      {service.deliverables?.length ? <section className="service-detail-section"><p className="eyebrow">DELIVERABLES</p><ul>{service.deliverables.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
      {service.exclusions?.length ? <section className="service-detail-section"><p className="eyebrow">NOT INCLUDED</p><ul>{service.exclusions.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
      {service.process?.length ? <section className="service-detail-section"><p className="eyebrow">HOW IT WORKS</p><ol>{service.process.map((item, index) => <li key={index + "-" + item}>{item}</li>)}</ol></section> : null}
      {service.packages?.length ? <section className="catalogue-grid" aria-label="Published packages">{service.packages.map((item) => <article className="catalogue-card" key={item.id ?? item.name}><h2>{item.name}</h2><p>{item.summary}</p>{item.deliverables?.length ? <ul>{item.deliverables.map((line) => <li key={line}>{line}</li>)}</ul> : null}{item.indicativePrice && <small>Indicative price: {formatPrice(item.indicativePrice, service.exchangeRate ?? null)}</small>}</article>)}</section> : null}
      {service.indicativePrice && <p className="service-price-note">{service.indicativePrice.min === service.indicativePrice.max ? "Listed price: " : "Indicative project range: "}{formatPrice(service.indicativePrice, service.exchangeRate ?? null)}. {service.indicativePrice.note ?? "Final pricing is confirmed after review."} This is not a binding quote.</p>}
      <div className="content-cta"><p>Ready to discuss this service?</p>{service.indicativePrice ? <Link className="button button-dark" href={"/checkout?services=" + encodeURIComponent(service.id)}>Continue to consultation checkout <span aria-hidden="true">↗</span></Link> : <Link className="button button-dark" href={"/inquiry?services=" + encodeURIComponent(service.id)}>Join the waitlist <span aria-hidden="true">↗</span></Link>}</div>
    </ContentPage>
  );
}
