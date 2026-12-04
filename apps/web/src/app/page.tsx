import Link from "next/link";
import { BRAND_CONFIG } from "@reevizit/shared";
import { SiteFooter, SiteHeader } from "../components/site-chrome";

const divisions = [
  {
    number: "01",
    name: "Design",
    description: "Visual identity, digital experiences and creative execution.",
    services: "Brand · Digital · Creative",
  },
  {
    number: "02",
    name: "Technology",
    description: "Web platforms, software systems and practical digital products.",
    services: "Web · Software · Systems",
  },
];

const steps = ["Discover", "Define", "Create", "Deliver"];

export default function HomePage() {
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />

      <main id="main-content">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> INDEPENDENT CREATIVE &amp; TECHNOLOGY COMPANY</p>
          <h1 id="hero-title">Good ideas deserve <em>good execution.</em></h1>
          <p className="hero-intro">
            We bring creative thinking and technology together to help businesses
            build, improve and move forward.
          </p>
          <div className="hero-actions">
            <a className="button button-dark" href="#divisions">Explore our capabilities <span aria-hidden="true">↗</span></a>
            <a className="text-link" href="#approach">How we work <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <div className="hero-art" aria-label="Abstract geometric brand artwork">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-disc"><span>R</span></div>
          <div className="art-caption"><span>IDEAS INTO REALITY</span><span>RV / 001</span></div>
        </div>
        <div className="hero-meta"><span>01 / A DIFFERENT WAY FORWARD</span><span>ABUJA · WORKING GLOBALLY</span></div>
      </section>

      <section className="divisions section-wrap" id="divisions" aria-labelledby="divisions-title">
        <div className="section-heading">
          <div><p className="eyebrow">CAPABILITIES</p><h2 id="divisions-title">Two disciplines.<br /><em>One capable team.</em></h2></div>
          <p className="section-aside">From the first spark of an idea to the systems that bring it to life, we connect the pieces that matter.</p>
        </div>
        <div className="division-grid">
          {divisions.map((division) => (
            <article className="division-card" key={division.number}>
              <div className="card-topline"><span>{division.number} / DIVISION</span><span aria-hidden="true">↗</span></div>
              <div className="division-symbol" aria-hidden="true">{division.number === "01" ? "✳" : "⌘"}</div>
              <h3>{division.name}</h3>
              <p>{division.description}</p>
              <div className="card-services">{division.services}</div>
              <Link className="division-link" href={division.number === "01" ? "/design" : "/technology"}>Explore {division.name.toLowerCase()} <span aria-hidden="true">↗</span></Link>
            </article>
          ))}
        </div>
      </section>

      <section className="approach" id="approach" aria-labelledby="approach-title">
        <div className="approach-inner">
          <div><p className="eyebrow">A CLEAR PROCESS</p><h2 id="approach-title">From possibility<br />to <em>progress.</em></h2></div>
          <div className="process-list">
            {steps.map((step, index) => (
              <div className="process-step" key={step}><span>0{index + 1}</span><strong>{step}</strong><span aria-hidden="true">↗</span></div>
            ))}
          </div>
        </div>
      </section>

      <section className="contact-band" id="contact">
        <div><p className="eyebrow">HAVE SOMETHING IN MIND?</p><h2>Let's make it <em>happen.</em></h2></div>
        <div className="contact-band-action"><p className="contact-note">Tell us what you have in mind. We review project inquiries before agreeing on the next step.</p><Link className="button button-dark" href="/inquiry">Start a project <span aria-hidden="true">↗</span></Link></div>
      </section>

      </main>
      <SiteFooter />
    </div>
  );
}
