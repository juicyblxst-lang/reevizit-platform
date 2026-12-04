import { BRAND_CONFIG } from "@reevizit/shared";

export default function HomePage() {
  return (
    <main className="foundation-page">
      <header className="foundation-header" aria-label="Application identity">
        <span className="wordmark">{BRAND_CONFIG.name}</span>
        <span className="stage-label">Platform foundation</span>
      </header>
      <section className="foundation-content" aria-labelledby="foundation-title">
        <p className="eyebrow">STAGE 01 · PROJECT FOUNDATION</p>
        <h1 id="foundation-title">The foundation is in place.</h1>
        <p className="intro">
          This is the initial application shell. The public website, visual identity,
          catalogue and business workflows will be added in their approved build stages.
        </p>
        <div className="status-panel">
          <span className="status-dot" aria-hidden="true" />
          <div>
            <strong>Application shell initialized</strong>
            <p>Reevizit · Development environment</p>
          </div>
        </div>
      </section>
      <footer className="foundation-footer">
        <span>Reevizit</span>
        <span>Creative &amp; Technology</span>
      </footer>
    </main>
  );
}
