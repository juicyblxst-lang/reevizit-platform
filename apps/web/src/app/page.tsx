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
            <h2 id="home-technology-title">A better experience starts beneath the surface.</h2>
            <p>Your customers see the product. They experience the speed, the simplicity and the confidence behind it. We build the digital platforms and business systems that make it work.</p>
          </div>
          <Link className="home-technology-link" href="/services?division=technology">Explore technology services <span aria-hidden="true">↗</span></Link>
        </section>

        <section className="home-customer-journey" aria-labelledby="home-journey-title">
          <div className="home-journey-heading">
            <p className="eyebrow">WHERE ARE YOU RIGHT NOW?</p>
            <h2 id="home-journey-title">Every business has a next move.</h2>
            <p>Maybe you are building something new. Maybe you are ready for more people to experience what you have built. Start with what you need right now.</p>
          </div>
          <div className="home-journey-choices">
            <Link className="home-journey-choice" href="/services?division=design">
              <span className="home-choice-number">01</span>
              <span className="home-choice-copy"><strong>I need to be trusted.</strong><small>Build a brand people recognise, understand and feel confident choosing.</small><em>Explore branding <b aria-hidden="true">↗</b></em></span>
            </Link>
            <Link className="home-journey-choice" href="/services?division=technology">
              <span className="home-choice-number">02</span>
              <span className="home-choice-copy"><strong>I need to launch.</strong><small>Turn your idea into a digital product or platform people can use.</small><em>Explore digital products <b aria-hidden="true">↗</b></em></span>
            </Link>
            <Link className="home-journey-choice" href="/services?division=technology">
              <span className="home-choice-number">03</span>
              <span className="home-choice-copy"><strong>I need to grow.</strong><small>Connect the systems, customer experiences and operations that help your business move forward.</small><em>Explore business systems <b aria-hidden="true">↗</b></em></span>
            </Link>
          </div>
        </section>

        <section className="home-after-selection" aria-labelledby="home-after-title">
          <div className="home-after-heading">
            <p className="eyebrow">WHAT HAPPENS NEXT?</p>
            <h2 id="home-after-title">A clear way from first conversation to finished work.</h2>
          </div>
          <div className="home-after-steps">
            <article><span>01</span><h3>We talk.</h3><p>Tell us what you are building, what is not working and where you want to go.</p></article>
            <article><span>02</span><h3>You see the plan.</h3><p>We align on the right service, scope and next steps before the work begins.</p></article>
            <article><span>03</span><h3>You watch it take shape.</h3><p>We work through the agreed deliverables and keep the process moving.</p></article>
            <article><span>04</span><h3>It is yours.</h3><p>You receive the completed work and the tools to put it into action.</p></article>
          </div>
        </section>

        <section className="home-final-invitation" aria-labelledby="home-final-title">
          <p className="eyebrow">YOUR NEXT MOVE STARTS HERE</p>
          <h2 id="home-final-title">Your customers are deciding. Give them a reason to choose you.</h2>
          <p>Choose where to start. We will take it from there.</p>
          <Link className="home-final-cta" href="/services">Choose where to start <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
