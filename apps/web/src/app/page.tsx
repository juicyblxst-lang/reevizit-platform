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
            <p className="rv-hero-intro">We build brands, digital experiences and technology that move businesses forward.</p>
            <div className="hero-actions">
              <Link className="button button-dark" href="/services">Start here <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></Link>
            </div>
          </div>
          <div className="rv-hero-glow" aria-hidden="true"><span className="rv-hero-orb" /><span className="rv-hero-ring" /></div>
        </section>

        <section className="rv-disciplines rv-disciplines-minimal" id="what-we-do" aria-labelledby="rv-disciplines-title">
          <div className="rv-section-heading">
            <div><p className="eyebrow">WHAT WE DO</p><h2 id="rv-disciplines-title">Design &amp; <em>technology.</em></h2></div>
          </div>
          <div className="rv-discipline-actions">
            <Link className="rv-discipline-link" href="/services?division=design">
              <strong>Design</strong>
              <span className="rv-discipline-arrow" aria-hidden="true">+</span>
            </Link>
            <Link className="rv-discipline-link" href="/services?division=technology">
              <strong>Technology</strong>
              <span className="rv-discipline-arrow" aria-hidden="true">+</span>
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
