import { BRAND_CONFIG } from "@reevizit/shared";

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
    <main className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <a className="brand" href="/" aria-label={BRAND_CONFIG.name + " home"}>
          <span className="brand-mark" aria-hidden="true">R.</span>
          <span>{BRAND_CONFIG.name}</span>
        </a>
        <nav className="primary-nav" aria-label="Main navigation">
          <a href="#divisions">What we do</a>
          <a href="#approach">Our approach</a>
          <a href="#contact">Contact</a>
        </nav>
        <details className="mobile-menu">
          <summary aria-label="Open navigation menu">Menu <span aria-hidden="true">＋</span></summary>
          <nav aria-label="Mobile navigation">
            <a href="#divisions">What we do</a>
            <a href="#approach">Our approach</a>
            <a href="#contact">Contact</a>
          </nav>
        </details>
        <a className="header-cta" href="#contact">Start a project <span aria-hidden="true">↗</span></a>
      </header>

      <section className="hero" id="main-content" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> INDEPENDENT CREATIVE &amp; TECHNOLOGY COMPANY</p>
          <h1 id="hero-title">Good ideas deserve <em>good execution.</em></h1>
          <p className="hero-intro">
            We bring creative thinking and technology together to help businesses
            build, improve and move forward.
          </p>
          <div className="hero-actions">
            <a className="button button-dark" href="#divisions">Explore our work <span aria-hidden="true">↗</span></a>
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
        <p className="contact-note">Contact details and the project inquiry experience are coming in a later build stage.</p>
      </section>

      <footer className="site-footer">
        <a className="brand footer-brand" href="/"><span className="brand-mark" aria-hidden="true">R.</span><span>{BRAND_CONFIG.name}</span></a>
        <p>Creative thinking. Technology that works.</p>
        <span>© {new Date().getFullYear()} {BRAND_CONFIG.name}</span>
      </footer>
    </main>
  );
}
