export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="Reevizit home">
        <img className="brand-wordmark" src="/brand/reevizit-wordmark.svg" alt="Reevizit" />
      </a>
      <nav className="primary-nav" aria-label="Main navigation">
        <a href="/#what-we-do">What we do</a>
        <a href="/services">Services</a>
      </nav>
      <details className="mobile-menu">
        <summary aria-label="Open navigation menu">Menu <span aria-hidden="true">＋</span></summary>
        <nav aria-label="Mobile navigation">
          <a href="/#what-we-do">What we do</a>
          <a href="/services">Services</a>
        </nav>
      </details>
      <a className="header-cta" href="/services">Start a project</a>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a className="brand footer-brand" href="/" aria-label="Reevizit home">
        <img className="brand-wordmark" src="/brand/reevizit-wordmark.svg" alt="Reevizit" />
      </a>
      <span>© {new Date().getFullYear()} Reevizit</span>
    </footer>
  );
}
