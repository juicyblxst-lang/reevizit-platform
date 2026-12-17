import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/site-chrome";

const packages = [
  {
    name: "Foundation",
    eyebrow: "BRAND DEVELOPMENT",
    price: "₦4,500,000",
    summary: "Establish your brand.",
    description: "Build a distinctive brand with the strategy, identity and visual consistency to give your business a clear place in the market.",
    includes: [
      "Brand strategy and positioning",
      "Brand naming, where required",
      "Logo and visual identity system",
      "Core brand applications",
      "Brand guidelines",
      "Editable source files",
    ],
    outcome: "A complete brand identity system, ready to be applied consistently across your business.",
  },
  {
    name: "Launch",
    eyebrow: "MARKET INTRODUCTION",
    price: "₦8,500,000",
    summary: "Take your brand to market.",
    description: "Turn an established brand into a professional market presence with the digital experience and communication materials needed to introduce your business to its audience.",
    includes: [
      "Website design and development",
      "Launch campaign assets",
      "Corporate presentations and stationery",
      "Social and digital content templates",
      "Market introduction support",
    ],
    outcome: "A professional website and coordinated launch materials that help your business present itself confidently to the market.",
  },
  {
    name: "Foundation + Launch",
    eyebrow: "END-TO-END BRAND ENGAGEMENT",
    price: "₦12,000,000",
    summary: "Build your brand. Take it to market.",
    description: "A coordinated engagement that takes your business from brand development through to its market introduction.",
    includes: [
      "Everything in Foundation",
      "Everything in Launch",
      "Coordinated brand-to-market execution",
      "Consistent identity across digital and corporate touchpoints",
    ],
    outcome: "A complete brand identity and professional market presence, developed as one connected engagement.",
  },
];

export const metadata = {
  title: "Design Packages Preview | Reevizit",
  description: "Preview the proposed Reevizit Design packages.",
};

export default function ServicesPreviewPage() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="services-page">
        <div className="services-page-heading">
          <Link className="catalogue-back" href="/services" aria-label="Back to services" title="Back to services">←</Link>
          <p className="eyebrow">REEVIZIT / DESIGN</p>
          <h1>Build your brand.<br /><em>Make your mark.</em></h1>
          <p className="services-page-intro">Three ways to establish your brand, introduce it to the market, or take care of both in one coordinated engagement.</p>
          <p className="eyebrow" role="status">DESIGN PACKAGE PREVIEW · NOT YET PUBLISHED TO THE LIVE CATALOGUE</p>
        </div>

        <section className="catalogue-section catalogue-bundles-section" aria-label="Proposed Design packages">
          <div className="catalogue-professional-grid catalogue-bundle-grid">
            {packages.map((item) => (
              <article className="catalogue-service-card catalogue-bundle-card" key={item.name}>
                <div className="catalogue-service-topline"><span>{item.eyebrow}</span></div>
                <h2>{item.name}</h2>
                <p className="catalogue-best-for"><strong>{item.summary}</strong></p>
                <p>{item.description}</p>
                <div className="catalogue-service-price">
                  <small>INDICATIVE PACKAGE PRICE</small>
                  <strong>{item.price}</strong>
                  <small>Final scope and pricing are confirmed during consultation.</small>
                </div>
                <div className="catalogue-scope-content">
                  <h3>What’s included</h3>
                  <ul>{item.includes.map((line) => <li key={line}>{line}</li>)}</ul>
                  <h3>What you leave with</h3>
                  <p>{item.outcome}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <p className="services-page-intro">Launch is available to businesses with an established brand identity. Foundation + Launch brings both stages together; it is presented as one coordinated engagement, not an advertised discount.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
