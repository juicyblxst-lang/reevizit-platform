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
          <p className="eyebrow"><span className="eyebrow-line" />THE DETAILS, MADE CLEAR</p>
          <h1>Clarity makes<br /><em>good work better.</em></h1>
          <p className="policies-intro">A straightforward guide to working with Reevizit. These policies explain what you can expect when you explore our services, start a project, and work with our team.</p>
          <p className="policies-updated">CUSTOMER POLICIES <span>·</span> VERSION 1.0</p>
        </div>
        <section className="policy-directory" aria-label="Reevizit customer policies">
          {policies.map((policy) => (
            <Link className="policy-directory-item" href={`/policies/${policy.slug}`} key={policy.slug}>
              <span className="policy-number">{policy.number}</span>
              <span className="policy-directory-copy"><strong>{policy.title}</strong><small>{policy.summary}</small></span>
              <span className="policy-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </section>
        <div className="policies-contact">
          <span>NEED A LITTLE CLARITY?</span>
          <p>If you have a question about any of these policies, get in touch before starting your project.</p>
          <Link href="/contact">Talk to Reevizit <span aria-hidden="true">↗</span></Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
