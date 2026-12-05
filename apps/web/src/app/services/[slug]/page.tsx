import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentPage } from "../../../components/content-page";

type PublicService = {
  id: string;
  division: "design" | "technology";
  name: string;
  slug: string;
  summary: string;
  description?: string;
  deliverables?: string[];
  process?: string[];
  indicativePrice?: { min: number; max: number; currency: "NGN" | "USD"; note?: string };
  packages?: Array<{ id?: string; name: string; summary: string; scope?: string[]; deliverables?: string[]; indicativePrice?: { min: number; max: number; currency: "NGN" | "USD"; note?: string } }>;
};

const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getPublishedService(slug: string): Promise<PublicService | null | "unavailable"> {
  if (!API_BASE_URL) return "unavailable";
  try {
    const response = await fetch(`${API_BASE_URL.replace(/\/$/, "")}/api/v1/catalogue/${encodeURIComponent(slug)}`, { cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) return "unavailable";
    const payload = await response.json();
    return payload.service ?? null;
  } catch {
    return "unavailable";
  }
}

function formatPrice(price: PublicService["indicativePrice"]) {
  if (!price) return null;
  const formatter = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });
  const symbol = price.currency === "NGN" ? "₦" : "$";
  return `${symbol}${formatter.format(price.min)} – ${symbol}${formatter.format(price.max)}`;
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
      eyebrow={`SERVICE / ${service.division.toUpperCase()}`}
      title={<>{service.name}<br /><em>Made purposeful.</em></>}
      intro={service.summary}
    >
      {service.description && <p className="service-description">{service.description}</p>}
      {service.deliverables?.length ? <section className="service-detail-section"><p className="eyebrow">DELIVERABLES</p><ul>{service.deliverables.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
      {service.process?.length ? <section className="service-detail-section"><p className="eyebrow">HOW IT WORKS</p><ol>{service.process.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ol></section> : null}
      {service.packages?.length ? <section className="catalogue-grid" aria-label="Published packages">{service.packages.map((item) => <article className="catalogue-card" key={item.id ?? item.name}><h2>{item.name}</h2><p>{item.summary}</p>{item.deliverables?.length ? <ul>{item.deliverables.map((line) => <li key={line}>{line}</li>)}</ul> : null}{item.indicativePrice && <small>Indicative range: {formatPrice(item.indicativePrice)}</small>}</article>)}</section> : null}
      {service.indicativePrice && <p className="service-price-note">Indicative range: {formatPrice(service.indicativePrice)}. {service.indicativePrice.note ?? "Final pricing is confirmed after review."} This is not a binding quote.</p>}
      <div className="content-cta"><p>Interested in this service?</p><Link className="button button-dark" href={`/inquiry?service=${encodeURIComponent(service.id)}`}>Include it in an inquiry <span aria-hidden="true">↗</span></Link></div>
    </ContentPage>
  );
}
