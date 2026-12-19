import Link from "next/link";
import { SiteFooter, SiteHeader } from "../../components/site-chrome";
import { policies } from "./policy-content";

export const metadata = {
  title: "Policies",
  description: "The policies and guidelines that apply when you work with Reevizit.",
};

export default function PoliciesPage() {
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content" className="policies-page">
        <div className="policies-heading">
          <p className="eyebrow"><span className="eyebrow-line" />POLICIES</p>
          <h1>Clarity makes<br /><em>good work better.</em></h1>
          <p className="policies-intro">A straightforward guide to working with Reevizit.</p>
        </div>
        <section className="policy-directory" aria-label="Reevizit customer policies">
          {policies.map((policy) => (
            <Link className="policy-directory-item" href={`/policies/${policy.slug}`} key={policy.slug}>
              <span className="policy-number">{policy.number}</span>
              <span className="policy-directory-copy"><strong>{policy.title}</strong><small>{policy.summary}</small></span>
              <span className="policy-arrow" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><path d="M5 15 15 5M6 5h9v9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            </Link>
          ))}
        </section>
        <div className="policies-contact">
          <p>If you have a question about any of these policies, get in touch before starting your project.</p>
          <a href="mailto:reevizit@gmail.com">Talk to Reevizit <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 15 15 5M6 5h9v9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></a>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
