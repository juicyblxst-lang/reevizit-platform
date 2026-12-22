import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";

export const metadata = {
  title: "reevizit — Creative & Technology",
  description: "We build the identity, platforms and systems that move ambitious businesses forward.",
};

export default function HomePage() {
  return (
    <div className="site-shell home-editorial">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        <section className="rv-hero rv-hero-minimal rv-door-hero" aria-labelledby="rv-hero-title">
          <div className="rv-door-scene" role="img" aria-label="A dark architectural entrance opened to a warm, illuminated interior." />
          <div className="rv-door-vignette" aria-hidden="true" />
          <div className="rv-hero-copy rv-door-copy">
            <p className="eyebrow">DESIGN × TECHNOLOGY</p>
            <h1 id="rv-hero-title">Open the door<br /><em>to what’s next.</em></h1>
            <p className="rv-hero-intro">We build the identity, platforms and systems that move ambitious businesses forward.</p>
            <div className="hero-actions">
              <Link className="button button-dark rv-door-cta" href="/services">Explore what we build <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></Link>
            </div>
          </div>
          <div className="rv-door-caption" aria-hidden="true"><span>REEVIZIT / 01</span><span>MAKE YOUR NEXT MOVE</span></div>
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
