import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { HomeMotion } from "../components/home-motion";
import { BrandPackageSelector } from "../components/brand-package-selector";

export const metadata = {
  title: "reevizit — The World, Connected.",
  description: "At Reevizit, we build the brands, products and technology shaping the future of global consumer finance.",
};

const storySections = [
  {
    number: "01",
    title: "Give your brand the presence it deserves.",
    copy: "Thoughtfully curated branding packages to help you establish your identity, earn customer confidence and enter the market with clarity.",
    action: "Brand my company",
    href: "/services?division=design",
    marker: "TRUST",
  },
  {
    number: "02",
    title: "Then it has to feel easy.",
    copy: "Open an account. Send. Save. Every tap should feel so clear that your customer never stops to wonder.",
    action: "Design my product",
    href: "/services?division=technology",
    marker: "EXPERIENCE",
  },
  {
    number: "03",
    title: "Underneath, it has to connect.",
    copy: "Your front end, your payments and your tools, working as one. Your customer never sees the joins.",
    action: "Integrate my systems",
    href: "/services?division=technology",
    marker: "INFRASTRUCTURE",
  },
  {
    number: "04",
    title: "Now you’re the one they recommend.",
    copy: "A launch that gives people a reason to try you, and the confidence to tell a friend.",
    action: "Find my package",
    href: "/services",
    marker: "MOMENTUM",
  },
];

const startingPoints = [
  {
    number: "01",
    title: "I need to be trusted",
    copy: "Look the part. Strategy, naming, visual identity and voice.",
    action: "Start my brand",
    href: "/services?division=design",
  },
  {
    number: "02",
    title: "I need to launch",
    copy: "Launch ready. Brand, app and web design, front-end build, systems integration and launch kit.",
    action: "Start my launch",
    href: "/services",
  },
  {
    number: "03",
    title: "I need to grow",
    copy: "Keep growing. Ongoing campaigns, product improvements and tech support.",
    action: "Start growing",
    href: "/services?division=technology",
  },
];

const steps = [
  { number: "1.", title: "We talk.", copy: "We learn your company, your customer and your market." },
  { number: "2.", title: "You see the plan.", copy: "Scope and dates, agreed in writing." },
  { number: "3.", title: "You watch it take shape.", copy: "You review the work at each stage." },
  { number: "4.", title: "It’s yours.", copy: "We hand over the finished files and code." },
];

type BrandPackage = { id: string; name: string; summary: string; outcome?: string | null; scope: string[]; indicativePrice?: { min: number; max: number; currency: "NGN" | "USD"; note?: string } };
type BrandCatalogue = { packages: BrandPackage[]; exchangeRate: { rate: number } | null };
const API_BASE_URL = process.env.REEVIZIT_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;

async function getBrandCatalogue(): Promise<BrandCatalogue> {
  if (!API_BASE_URL) return { packages: [], exchangeRate: null };
  try {
    const response = await fetch(API_BASE_URL.replace(/\\/$/, "") + "/api/v1/catalogue", { cache: "no-store" });
    if (!response.ok) return { packages: [], exchangeRate: null };
    const payload = await response.json();
    const service = (payload.services ?? []).find((item: { division?: string; slug?: string }) => item.division === "design" && item.slug === "branding");
    return {
      packages: Array.isArray(service?.packages) ? service.packages : [],
      exchangeRate: payload.exchangeRate && Number.isFinite(payload.exchangeRate.rate) ? payload.exchangeRate : null,
    };
  } catch {
    return { packages: [], exchangeRate: null };
  }
}

export default async function HomePage() {
  const brandCatalogue = await getBrandCatalogue();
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
            <a className="home-scroll-cue" href="#story"><span aria-hidden="true">↓</span> Scroll to explore</a>
          </div>
        </section>

        <HomeMotion>
        <section className="rv-story" id="story" aria-label="How we build trust, experience and momentum">
          {storySections.map((section, index) => (
            <article className={`rv-story-panel rv-story-panel-${index + 1}`} key={section.number}>
              <div className="rv-story-content">
                <h2>{section.title}</h2>
                <p>{section.copy}</p>
                {index === 0 ? (
                  <BrandPackageSelector packages={brandCatalogue.packages} exchangeRate={brandCatalogue.exchangeRate} />
                ) : (
                  <Link className="rv-story-cta rv-story-cta-compact" href={section.href}>
                    {section.action}
                  </Link>
                )}
              </div>
            </article>
          ))}
        </section>

        <section className="rv-start-section" aria-labelledby="rv-start-title">
          <div className="rv-section-heading">
            <p className="rv-section-kicker">YOUR NEXT MOVE</p>
            <h2 id="rv-start-title">Where are you right now?</h2>
          </div>
          <div className="rv-start-grid">
            {startingPoints.map((item) => (
              <Link className="rv-start-card" href={item.href} key={item.number}>
                <span className="rv-start-number">{item.number}</span>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <span className="rv-start-action">{item.action}<b aria-hidden="true">↗</b></span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rv-process-section" aria-labelledby="rv-process-title">
          <div className="rv-section-heading">
            <p className="rv-section-kicker">A CLEAR PROCESS</p>
            <h2 id="rv-process-title">What happens after you pay.</h2>
          </div>
          <div className="rv-process-grid">
            {steps.map((step) => (
              <article className="rv-process-step" key={step.number}>
                <span className="rv-process-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rv-closing-section">
          <p className="rv-section-kicker">REEVIZIT</p>
          <h2>Your customers are deciding. Give them a reason.</h2>
          <Link className="rv-closing-cta" href="/services">Choose where to start<span aria-hidden="true">↗</span></Link>
        </section>
        </HomeMotion>
      </main>
      <SiteFooter />
    </div>
  );
}
