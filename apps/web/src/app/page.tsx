import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { HomeMotion } from "../components/home-motion";

export const metadata = {
  title: "reevizit — The World, Connected.",
  description: "At Reevizit, we build the brands, products and technology shaping the future of global consumer finance.",
};

const storySections = [
  {
    number: "01",
    title: "First, they have to believe you.",
    copy: "Before anyone reads your terms, they judge your name, your look and your voice. We make all three say: your money is in serious hands.",
    action: "Brand my company",
    href: "/services?division=design",
    marker: "TRUST",
  },
  {
    number: "02",
    title: "Then it has to feel easy.",
    copy: "Open an account. Send. Save. Every tap should feel so clear that your customer never stops to wonder.",
    action: "Design my product",
    href: "/services?division=technology",
    marker: "EXPERIENCE",
  },
  {
    number: "03",
    title: "Underneath, it has to connect.",
    copy: "Your front end, your payments and your tools, working as one. Your customer never sees the joins.",
    action: "Integrate my systems",
    href: "/services?division=technology",
    marker: "INFRASTRUCTURE",
  },
  {
    number: "04",
    title: "Now you’re the one they recommend.",
    copy: "A launch that gives people a reason to try you, and the confidence to tell a friend.",
    action: "Find my package",
    href: "/services",
    marker: "MOMENTUM",
  },
];

const startingPoints = [
  {
    number: "01",
    title: "I need to be trusted",
    copy: "Look the part. Strategy, naming, visual identity and voice.",
    action: "Start my brand",
    href: "/services?division=design",
  },
  {
    number: "02",
    title: "I need to launch",
    copy: "Launch ready. Brand, app and web design, front-end build, systems integration and launch kit.",
    action: "Start my launch",
    href: "/services",
  },
  {
    number: "03",
    title: "I need to grow",
    copy: "Keep growing. Ongoing campaigns, product improvements and tech support.",
    action: "Start growing",
    href: "/services?division=technology",
  },
];

const steps = [
  { number: "1.", title: "We talk.", copy: "We learn your company, your customer and your market." },
  { number: "2.", title: "You see the plan.", copy: "Scope and dates, agreed in writing." },
  { number: "3.", title: "You watch it take shape.", copy: "You review the work at each stage." },
  { number: "4.", title: "It’s yours.", copy: "We hand over the finished files and code." },
];

export default function HomePage() {
  return (
    <div className="site-shell home-editorial home-continuous">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        <section className="rv-hero rv-hero-minimal rv-hero-bamboo" aria-labelledby="rv-hero-title">
          <div className="rv-hero-copy">
            <h1 id="rv-hero-title">The World,<br />Connected.</h1>
            <p className="rv-hero-intro">At Reevizit, we build the brands, products and technology shaping the future of global consumer finance.</p>
            <div className="hero-actions">
              <Link className="button button-dark" href="/services">Start a Project</Link>
            </div>
            <a className="home-scroll-cue" href="#story"><span aria-hidden="true">↓</span> Scroll to explore</a>
          </div>
        </section>

        <HomeMotion>
        <section className="rv-story" id="story" aria-label="How we build trust, experience and momentum">
          {storySections.map((section, index) => (
            <article className={`rv-story-panel rv-story-panel-${index + 1}`} key={section.number}>
              {index !== 0 && (
                <div className="rv-story-meta">
                  <span>{section.number} / 04</span>
                  <span>{section.marker}</span>
                </div>
              )}
              <div className="rv-story-content">
                <h2>{section.title}</h2>
                <p>{section.copy}</p>
                <Link className={index === 0 ? "rv-story-cta rv-story-cta-compact" : "rv-story-cta"} href={section.href}>
                  {section.action}{index !== 0 && <span aria-hidden="true">↗</span>}
                </Link>
              </div>
              {index !== 0 && (
                <div className="rv-story-visual" aria-hidden="true">
                  <span className="rv-story-orbit rv-story-orbit-one" />
                  <span className="rv-story-orbit rv-story-orbit-two" />
                  <span className="rv-story-core">{section.number}</span>
                  <span className="rv-story-visual-caption">{section.marker}</span>
                </div>
              )}
            </article>
          ))}
        </section>

        <section className="rv-start-section" aria-labelledby="rv-start-title">
          <div className="rv-section-heading">
            <p className="rv-section-kicker">YOUR NEXT MOVE</p>
            <h2 id="rv-start-title">Where are you right now?</h2>
          </div>
          <div className="rv-start-grid">
            {startingPoints.map((item) => (
              <Link className="rv-start-card" href={item.href} key={item.number}>
                <span className="rv-start-number">{item.number}</span>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <span className="rv-start-action">{item.action}<b aria-hidden="true">↗</b></span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rv-process-section" aria-labelledby="rv-process-title">
          <div className="rv-section-heading">
            <p className="rv-section-kicker">A CLEAR PROCESS</p>
            <h2 id="rv-process-title">What happens after you pay.</h2>
          </div>
          <div className="rv-process-grid">
            {steps.map((step) => (
              <article className="rv-process-step" key={step.number}>
                <span className="rv-process-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rv-closing-section">
          <p className="rv-section-kicker">REEVIZIT</p>
          <h2>Your customers are deciding. Give them a reason.</h2>
          <Link className="rv-closing-cta" href="/services">Choose where to start<span aria-hidden="true">↗</span></Link>
        </section>
        </HomeMotion>
      </main>
      <SiteFooter />
    </div>
  );
}
