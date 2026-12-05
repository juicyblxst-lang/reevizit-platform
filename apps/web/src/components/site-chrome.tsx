import { BRAND_CONFIG } from "@reevizit/shared";

export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label={BRAND_CONFIG.name + " home"}>
        <span className="brand-mark" aria-hidden="true">R.</span>
        <span>{BRAND_CONFIG.name}</span>
      </a>
      <nav className="primary-nav" aria-label="Main navigation">
        <a href="/#divisions">What we do</a>\n        <a href="/services">Services</a>
        <a href="/#approach">Our approach</a>
        <a href="/contact">Contact</a>
      </nav>
      <details className="mobile-menu">
        <summary aria-label="Open navigation menu">Menu <span aria-hidden="true">＋</span></summary>
        <nav aria-label="Mobile navigation">
          <a href="/#divisions">What we do</a>\n          <a href="/services">Services</a>
          <a href="/#approach">Our approach</a>
          <a href="/contact">Contact</a>
        </nav>
      </details>
      <a className="header-cta" href="/inquiry">Start a project <span aria-hidden="true">↗</span></a>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a className="brand footer-brand" href="/">
        <span className="brand-mark" aria-hidden="true">R.</span>
        <span>{BRAND_CONFIG.name}</span>
      </a>
      <p>Creative thinking. Technology that works.</p>
      <span>© {new Date().getFullYear()} {BRAND_CONFIG.name}</span>
    </footer>
  );
}
