import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { CatalogueBrowser } from "../components/catalogue-browser";

type PublicPrice = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type PublicService = {
  id: string; division: "design" | "technology"; category: string; displayOrder: number;
  exclusions?: string[]; name: string; slug: string; summary: string; indicativePrice?: PublicPrice;
  packages?: Array<{ id: string; name: string; summary: string; scope: string[]; indicativePrice?: PublicPrice }>;
};
type PublicPackage = {
  id: string; division: "design" | "technology"; name: string; summary: string; outcome?: string | null; scope: string[];
  includedServices: Array<{ id: string; name: string; slug: string; indicativePrice?: PublicPrice }>;
  componentServiceIds?: string[];
  indicativePrice?: PublicPrice;
};
type ExchangeRate = { baseCurrency: "USD"; quoteCurrency: "NGN"; rate: number; source: string; observedAt: string } | null;
const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getPublishedCatalogue(): Promise<{ services: PublicService[]; packages: PublicPackage[]; exchangeRate: ExchangeRate } | null> {
  if (!API_BASE_URL) return null;
  try {
    const response = await fetch(API_BASE_URL.replace(/\\/$/, "") + "/api/v1/catalogue", { cache: "no-store" });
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
  title: "reevizit — The World, Connected.",
  description: "At Reevizit, we build the brands, products and technology shaping the future of global consumer finance.",
};

export default async function HomePage() {
  const catalogue = await getPublishedCatalogue();
  const designServices = catalogue?.services.filter((service) => service.division === "design") ?? [];
  const designPackages = catalogue?.packages.filter((item) => item.division === "design") ?? [];

  return (
    <div className="site-shell home-editorial home-continuous">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        <section className="rv-hero rv-hero-minimal rv-hero-bamboo" aria-labelledby="rv-hero-title">
          <div className="rv-hero-copy">
            <h1 id="rv-hero-title">The World,<br />Connected.</h1>
            <p className="rv-hero-intro">At Reevizit, we build the brands, products and technology shaping the future of global consumer finance.</p>
            <div className="hero-actions">
              <Link className="button button-dark" href="/services">Start a Project</Link>
            </div>
            <a className="home-scroll-cue" href="#design-services"><span aria-hidden="true">↓</span> Scroll to explore</a>
          </div>
        </section>

        <section className="home-design-section" id="design-services" aria-labelledby="home-design-title">
          <div className="home-design-intro">
            <p className="eyebrow">01 / DESIGN</p>
            <h2 id="home-design-title">Branding.</h2>
            <p>Build a distinctive brand people recognise, trust and choose. From strategy and identity to the assets that bring your brand into the world.</p>
          </div>
          {catalogue ? (
            <CatalogueBrowser
              services={designServices}
              packages={designPackages}
              exchangeRate={catalogue.exchangeRate}
              selectedDivision="design"
              initialCurrency="USD"
            />
          ) : (
            <div className="home-catalogue-unavailable">
              <p>Our branding packages are temporarily unavailable.</p>
              <Link href="/services?division=design">Explore design services</Link>
            </div>
          )}
        </section>

        <section className="home-technology-teaser" aria-labelledby="home-technology-title">
          <div>
            <p className="eyebrow">02 / TECHNOLOGY</p>
            <h2 id="home-technology-title">Technology that moves business forward.</h2>
            <p>Digital products and business systems built around the way people live, transact and work.</p>
          </div>
          <Link className="home-technology-link" href="/services?division=technology">Explore technology <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
