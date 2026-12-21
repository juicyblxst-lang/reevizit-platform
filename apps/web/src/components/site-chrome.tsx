export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="Reevizit home">
        <img className="brand-wordmark" src="/brand/reevizit-wordmark.svg" alt="Reevizit" />
        <span className="brand-christmas-hat" aria-hidden="true">
          <svg viewBox="0 0 52 42" role="presentation">
            <path d="M7 28C11 15 23 5 39 5c3 0 6 1 8 3-5 7-8 14-8 22L7 28Z" fill="#D93635" />
            <path d="M7 28c10-2 23 1 33 2l-1 7c-11-2-23-4-34-2-3 0-4-2-3-4 1-2 3-3 5-3Z" fill="#F7F1E8" />
            <circle cx="45" cy="8" r="5" fill="#F7F1E8" />
            <path d="M13 25c7-1 16 0 24 2" fill="none" stroke="#A92328" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </span>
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
