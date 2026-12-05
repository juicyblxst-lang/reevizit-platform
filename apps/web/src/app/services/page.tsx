import Link from "next/link";
import { ContentPage } from "../../components/content-page";
import { CatalogueBrowser } from "../../components/catalogue-browser";

type PublicPrice = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type PublicService = {
  id: string;
  division: "design" | "technology";
  category: string;
  displayOrder: number;
  exclusions?: string[];
  name: string;
  slug: string;
  summary: string;
  indicativePrice?: PublicPrice;
};
type PublicPackage = {
  id: string;
  division: "design" | "technology";
  name: string;
  summary: string;
  scope: string[];
  includedServices: Array<{ id: string; name: string; slug: string; indicativePrice?: PublicPrice }>;
  indicativePrice?: PublicPrice;
};
type ExchangeRate = {
  baseCurrency: "USD";
  quoteCurrency: "NGN";
  rate: number;
  source: string;
  observedAt: string;
} | null;

const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getPublishedCatalogue(): Promise<{
  services: PublicService[];
  packages: PublicPackage[];
  exchangeRate: ExchangeRate;
} | null> {
  if (!API_BASE_URL) return null;
  try {
    const response = await fetch(API_BASE_URL.replace(/\/$/, "") + "/api/v1/catalogue", { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json();
    return {
      services: Array.isArray(payload.services) ? payload.services : [],
      packages: Array.isArray(payload.packages) ? payload.packages : [],
      exchangeRate: payload.exchangeRate && Number.isFinite(payload.exchangeRate.rate) ? payload.exchangeRate : null,
    };
  } catch {
    return null;
  }
}

export const metadata = {
  title: "Services We Offer",
  description: "Explore Reevizit's available Design and Technology services.",
};

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ division?: string }>;
}) {
  const { division } = await searchParams;
  const selectedDivision = division === "design" || division === "technology" ? division : "all";
  const catalogue = await getPublishedCatalogue();

  return (
    <ContentPage
      eyebrow="SERVICES WE OFFER"
      title={<>The right work.<br /><em>Clearly defined.</em></>}
      intro="Explore services that are currently available, pick your preferred service/services and follow the next steps."
    >
      <nav className="catalogue-filters" aria-label="Filter services by division">
        <Link aria-current={selectedDivision === "all" ? "page" : undefined} href="/services">All services</Link>
        <Link aria-current={selectedDivision === "design" ? "page" : undefined} href="/services?division=design">Design</Link>
        <Link aria-current={selectedDivision === "technology" ? "page" : undefined} href="/services?division=technology">Technology</Link>
      </nav>
      {catalogue === null ? (
        <section className="service-empty-state" role="status">
          <h2>Catalogue temporarily unavailable.</h2>
          <p>We could not load the available services right now. Please try again shortly.</p>
          <Link className="button button-dark" href="/inquiry">Start an inquiry <span aria-hidden="true">↗</span></Link>
        </section>
      ) : (
        <CatalogueBrowser
          services={catalogue.services}
          packages={catalogue.packages}
          exchangeRate={catalogue.exchangeRate}
          selectedDivision={selectedDivision}
        />
      )}
    </ContentPage>
  );
}
