import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../../components/site-chrome";
import { policies, policyBySlug } from "../policy-content";

export function generateStaticParams() {
  return policies.map((policy) => ({ slug: policy.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const policy = policyBySlug[slug];
  return policy ? { title: policy.title, description: policy.summary } : {};
}

export default async function PolicyDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const policy = policyBySlug[slug];
  if (!policy) notFound();

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content" className="policy-detail-page">
        <div className="policy-detail-top">
          <Link className="policy-back" href="/policies"><span aria-hidden="true">←</span> All policies</Link>
          <p className="eyebrow"><span className="eyebrow-line" />REEVIZIT CUSTOMER POLICIES <span className="policy-detail-index">{policy.number} / 07</span></p>
          <h1>{policy.title}</h1>
          <p className="policy-detail-intro">{policy.summary}</p>
          <p className="policy-detail-date">LAST UPDATED <strong>{policy.updated}</strong></p>
        </div>
        <div className="policy-detail-layout">
          <aside className="policy-detail-nav" aria-label="Other policies">
            <span>IN THIS SECTION</span>
            {policies.map((item) => (
              <Link className={item.slug === slug ? "is-current" : ""} href={`/policies/${item.slug}`} key={item.slug}>
                <small>{item.number}</small>{item.title}
              </Link>
            ))}
          </aside>
          <article className="policy-document">
            <p className="policy-document-opening">Our aim is to make the expectations around every engagement clear, from the first conversation to final delivery.</p>
            {policy.sections.map((section, index) => (
              <section className="policy-document-section" key={section.heading}>
                <div className="policy-section-number">{String(index + 1).padStart(2, "0")}</div>
                <div>
                  <h2>{section.heading}</h2>
                  {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
                </div>
              </section>
            ))}
            <div className="policy-document-end">
              <span>REEVIZIT · CREATIVE & TECHNOLOGY STUDIO</span>
              <Link href="/contact">Questions? Talk to us <span aria-hidden="true">↗</span></Link>
            </div>
          </article>
        </div>
        <nav className="policy-pagination" aria-label="Policy navigation">
          {(() => {
            const index = policies.findIndex((item) => item.slug === slug);
            const previous = policies[index - 1];
            const next = policies[index + 1];
            return <>
              {previous ? <Link href={`/policies/${previous.slug}`}><small>PREVIOUS</small><strong>← {previous.title}</strong></Link> : <span />}
              {next ? <Link href={`/policies/${next.slug}`}><small>NEXT</small><strong>{next.title} →</strong></Link> : <span />}
            </>;
          })()}
        </nav>
      </main>
      <SiteFooter />
    </div>
  );
}
