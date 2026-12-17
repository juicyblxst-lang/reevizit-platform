import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/site-chrome";
import { CatalogueBrowser } from "../../components/catalogue-browser";

type PublicPrice = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type PublicService = {
  id: string; division: "design" | "technology"; category: string; displayOrder: number;
  exclusions?: string[]; name: string; slug: string; summary: string; indicativePrice?: PublicPrice;
};
type PublicPackage = {
  id: string; division: "design" | "technology"; name: string; summary: string; outcome?: string | null; scope: string[];
  includedServices: Array<{ id: string; name: string; slug: string; indicativePrice?: PublicPrice }>;
  indicativePrice?: PublicPrice;
};
type ExchangeRate = { baseCurrency: "USD"; quoteCurrency: "NGN"; rate: number; source: string; observedAt: string } | null;
const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getPublishedCatalogue(): Promise<{ services: PublicService[]; packages: PublicPackage[]; exchangeRate: ExchangeRate } | null> {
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
  } catch { return null; }
}

export const metadata = {
  title: "Services",
  description: "Choose a Reevizit Design or Technology service.",
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ division?: string; currency?: string }> }) {
  const { division, currency } = await searchParams;
  const initialCurrency = currency === "NGN" ? "NGN" : "USD";
  const selectedDivision = division === "design" || division === "technology" ? division : "all";
  const catalogue = await getPublishedCatalogue();

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="services-page">
        <div className="services-page-heading">
          <Link className="catalogue-back" href="/" aria-label="Back to home" title="Back to home"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></Link>
          <h1>Where would you like to <em>begin?</em></h1>
          <p className="services-page-intro">Explore our Design and Technology services. Choose a starting point that fits your goals; we’ll take it from there.</p>
          <p className="services-page-reassurance">Your selection is a starting point. We’ll discuss your goals and confirm the scope together before work begins.</p>
        </div>
        <nav className="catalogue-filters" aria-label="Filter services by division">
          <Link aria-current={selectedDivision === "all" ? "page" : undefined} href={"/services?currency=" + initialCurrency}>All</Link>
          <Link aria-current={selectedDivision === "design" ? "page" : undefined} href={"/services?division=design&currency=" + initialCurrency}>Design</Link>
          <Link aria-current={selectedDivision === "technology" ? "page" : undefined} href={"/services?division=technology&currency=" + initialCurrency}>Technology</Link>
        </nav>
        {catalogue === null ? (
          <section className="service-empty-state" role="status">
            <h2>Services are temporarily unavailable.</h2>
            <p>Please try again in a moment.</p>
            <Link className="button button-dark" href="/services">Try again</Link>
          </section>
        ) : (
          <CatalogueBrowser services={catalogue.services} packages={catalogue.packages} exchangeRate={catalogue.exchangeRate} selectedDivision={selectedDivision} initialCurrency={initialCurrency} />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
