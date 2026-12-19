import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/site-chrome";

export const metadata = {
  title: "Technology",
  description: "Explore Reevizit's technology services across four connected categories.",
};

const categories = [
  {
    number: "01",
    name: "Digital Platforms & Experiences",
    slug: "digital-platforms-experiences",
    description: "Digital products and customer-facing platforms designed around the experiences your business needs.",
  },
  {
    number: "02",
    name: "Business Systems & Operations",
    slug: "business-systems-operations",
    description: "Connected systems and practical software that support the way your business operates.",
  },
  {
    number: "03",
    name: "AI & Intelligent Automation",
    slug: "ai-intelligent-automation",
    description: "Intelligent tools and automation that help make work more capable and efficient.",
  },
  {
    number: "04",
    name: "Fintech & Payment Infrastructure",
    slug: "fintech-payment-infrastructure",
    description: "Financial technology, payment experiences and infrastructure for digital transactions.",
  },
];

export default function TechnologyPage() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="technology-catalogue-page">
        <section className="technology-catalogue-intro">
          <p className="eyebrow">DIVISION 02 / TECHNOLOGY</p>
          <h1>Technology that moves<br /><em>business forward.</em></h1>
          <p className="technology-catalogue-lede">
            Explore our technology services through four connected categories. Choose a category to browse its individual services.
          </p>
        </section>

        <section className="technology-category-grid" aria-label="Browse Technology categories">
          {categories.map((category) => (
            <Link
              className="technology-category-card"
              href={"/services?division=technology&category=" + category.slug}
              key={category.slug}
            >
              <div className="technology-category-topline">
                <span>{category.number} / CATEGORY</span>
                <span className="technology-category-arrow" aria-hidden="true">↗</span>
              </div>
              <h2>{category.name}</h2>
              <p>{category.description}</p>
              <span className="technology-category-action">Explore category <span aria-hidden="true">→</span></span>
            </Link>
          ))}
        </section>

        <section className="technology-standalone-entry">
          <div>
            <p className="eyebrow">SEPARATE CATALOGUE LISTING</p>
            <h2>Production Payment Verification</h2>
            <p>This service is kept separate from the four Technology categories.</p>
          </div>
          <Link className="button button-dark" href="/services?division=technology&category=standalone">
            View standalone service <span aria-hidden="true">→</span>
          </Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
