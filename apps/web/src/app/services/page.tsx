import Link from "next/link";
import { ContentPage } from "../../components/content-page";

type PublicService = {
  id: string;
  division: "design" | "technology";
  name: string;
  slug: string;
  summary: string;
  indicativePrice?: { min: number; max: number; currency: "NGN" | "USD"; note?: string };
};

const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getPublishedServices(): Promise<PublicService[] | null> {
  if (!API_BASE_URL) return null;
  try {
    const response = await fetch(`${API_BASE_URL.replace(/\/$/, "")}/api/v1/catalogue`, { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json();
    return Array.isArray(payload.services) ? payload.services : [];
  } catch {
    return null;
  }
}

function formatPrice(price: PublicService["indicativePrice"]) {
  if (!price) return null;
  const formatter = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });
  const symbol = price.currency === "NGN" ? "₦" : "$";
  return `${symbol}${formatter.format(price.min)} – ${symbol}${formatter.format(price.max)}`;
}

export const metadata = {
  title: "Services",
  description: "Explore Reevizit's published Design and Technology services.",
};

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ division?: string }>;
}) {
  const { division } = await searchParams;
  const selectedDivision = division === "design" || division === "technology" ? division : "all";
  const services = await getPublishedServices();
  const visibleServices = services?.filter((service) =>
    selectedDivision === "all" || service.division === selectedDivision
  ) ?? [];

  return (
    <ContentPage
      eyebrow="SERVICES / PUBLISHED CATALOGUE"
      title={<>The right work.<br /><em>Clearly defined.</em></>}
      intro="Explore the services currently published by Reevizit. Each listing is maintained by the team; unpublished services are not shown."
    >
      <nav className="catalogue-filters" aria-label="Filter services by division">
        <Link aria-current={selectedDivision === "all" ? "page" : undefined} href="/services">All services</Link>
        <Link aria-current={selectedDivision === "design" ? "page" : undefined} href="/services?division=design">Design</Link>
        <Link aria-current={selectedDivision === "technology" ? "page" : undefined} href="/services?division=technology">Technology</Link>
      </nav>
      {services === null ? (
        <section className="service-empty-state" role="status">
          <h2>Catalogue temporarily unavailable.</h2>
          <p>The published service catalogue is not connected yet. Please check back soon or send a general project inquiry.</p>
          <Link className="button button-dark" href="/inquiry">Start an inquiry <span aria-hidden="true">↗</span></Link>
        </section>
      ) : visibleServices.length === 0 ? (
        <section className="service-empty-state">
          <h2>No published services here yet.</h2>
          <p>We do not display draft or unpublished services. You can still tell us what you need and the team will review your brief.</p>
          <Link className="button button-dark" href="/inquiry">Describe your project <span aria-hidden="true">↗</span></Link>
        </section>
      ) : (
        <section className="catalogue-grid" aria-label="Published services">
          {visibleServices.map((service) => (
            <article className="catalogue-card" key={service.id}>
              <p className="eyebrow">{service.division === "design" ? "DESIGN" : "TECHNOLOGY"}</p>
              <h2>{service.name}</h2>
              <p>{service.summary}</p>
              {service.indicativePrice && <small>Indicative range: {formatPrice(service.indicativePrice)}</small>}
              <Link className="division-link" href={`/services/${encodeURIComponent(service.slug)}`}>View service <span aria-hidden="true">↗</span></Link>
            </article>
          ))}
        </section>
      )}
    </ContentPage>
  );
}
