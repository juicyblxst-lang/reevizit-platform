import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";

export const metadata = {
  title: "reevizit — Creative & Technology",
  description: "Creative work and useful technology for ambitious businesses.",
};

export default function HomePage() {
  return (
    <div className="site-shell home-editorial">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        <section className="rv-hero rv-hero-minimal" aria-labelledby="rv-hero-title">
          <div className="rv-hero-copy">
            <h1 id="rv-hero-title">Creative work.<br /><em>Engineered well.</em></h1>
            <p className="rv-hero-intro">Big ideas deserve equally capable hands.</p>
            <div className="hero-actions">
              <Link className="button button-dark" href="/services">Find your starting point <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></Link>
            </div>
          </div>
          <div className="rv-hero-image-wrap">
            <img
              className="rv-hero-image"
              src="/images/reevizit-hero.jpg"
              alt="A man seated by an aircraft window, wearing headphones and holding a glass."
              fetchPriority="high"
            />
          </div>
        </section>

        <section className="rv-disciplines rv-disciplines-minimal" id="what-we-do" aria-labelledby="rv-disciplines-title">
          <div className="rv-section-heading">
            <div><p className="eyebrow">WHAT WE DO</p></div>
          </div>
          <div className="rv-discipline-actions">
            <Link className="rv-discipline-link" href="/services?division=design">
              <span className="rv-discipline-content">
                <strong>Design</strong>
                <span className="rv-discipline-message">We can help you build and establish your brand identity.</span>
              </span>
              <span className="rv-discipline-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></span>
            </Link>
            <Link className="rv-discipline-link" href="/services?division=technology">
              <span className="rv-discipline-content">
                <strong>Technology</strong>
                <span className="rv-discipline-message">We can also help you build your website, app or business system.</span>
              </span>
              <span className="rv-discipline-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></span>
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
