import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";

const disciplines = [
  {
    name: "Design",
    descriptor: "Make the first impression count.",
    description: "Identity, digital experiences and creative work that give good businesses a distinct point of view.",
    capabilities: ["Brand identity", "Websites & e-commerce", "Motion & visual content"],
    href: "/services?division=design",
    mark: "D.",
    meta: "IDENTITY / EXPERIENCE / EXPRESSION",
  },
  {
    name: "Technology",
    descriptor: "Make the complex work simply.",
    description: "Thoughtful software, automation and digital infrastructure built around real business needs.",
    capabilities: ["AI & automation", "Fintech & payments", "Trading & analytics"],
    href: "/services?division=technology",
    mark: "T.",
    meta: "SOFTWARE / SYSTEMS / INTELLIGENCE",
  },
];

const process = [
  ["Understand", "We start with the problem, the people and the outcome that matters."],
  ["Shape", "We define a clear direction, scope and practical way forward."],
  ["Build", "The right creative and technical work comes together with care."],
  ["Move forward", "We deliver, hand over and help you take the next step."],
];

export const metadata = {
  title: "Reevizit — Creative thinking. Technology that works.",
  description: "An independent creative and technology studio building brands, digital experiences and useful technology for ambitious businesses.",
};

export default function HomePage() {
  return (
    <div className="site-shell home-editorial">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />

      <main id="main-content">
        <section className="rv-hero" aria-labelledby="rv-hero-title">
          <div className="rv-hero-topline"><span>INDEPENDENT CREATIVE &amp; TECHNOLOGY STUDIO</span><span>ABUJA · WORKING EVERYWHERE</span></div>
          <div className="rv-hero-layout">
            <div className="rv-hero-copy">
              <p className="eyebrow"><span className="eyebrow-line" /> IDEAS, MADE USEFUL.</p>
              <h1 id="rv-hero-title">Make room for <em>what’s next.</em></h1>
              <p className="rv-hero-intro">We bring creative thinking and technology together to help ambitious businesses build with clarity, move with confidence and grow with intention.</p>
              <div className="hero-actions">
                <Link className="button button-dark" href="/services">Explore what we do <span aria-hidden="true">↗</span></Link>
                <a className="text-link" href="#studio">Get to know us <span aria-hidden="true">↓</span></a>
              </div>
            </div>
            <div className="rv-hero-art" role="img" aria-label="Original Reevizit typographic artwork, built from the studio's R mark and geometric forms">
              <div className="rv-art-index"><span>RV / STUDIO</span><span>CREATIVE × TECHNOLOGY</span></div>
              <div className="rv-art-grid" />
              <div className="rv-art-orbit rv-art-orbit-one" />
              <div className="rv-art-orbit rv-art-orbit-two" />
              <div className="rv-art-panel rv-art-panel-back"><span>THINK</span><span>MAKE</span><span>MOVE</span></div>
              <div className="rv-art-monogram">R<span>.</span></div>
              <div className="rv-art-disc" />
              <div className="rv-art-caption"><strong>REVISIT THE POSSIBLE.</strong><span>CREATIVE THINKING. TECHNOLOGY THAT WORKS.</span></div>
            </div>
          </div>
          <div className="rv-hero-bottomline"><span>GOOD IDEAS DESERVE GOOD EXECUTION.</span><a href="#studio">SCROLL TO EXPLORE <span aria-hidden="true">↓</span></a><span>EST. FOR WHAT’S NEXT</span></div>
        </section>

        <section className="rv-manifesto" id="studio" aria-labelledby="rv-manifesto-title">
          <p className="eyebrow">A STUDIO BUILT AROUND PROGRESS</p>
          <h2 id="rv-manifesto-title">The strongest ideas happen when <span>creative vision</span> meets <em>technology that works.</em></h2>
          <p className="rv-manifesto-note">Not noise for the sake of it. Not complexity for show. Just considered work that helps businesses take their next step.</p>
          <div className="rv-manifesto-rule"><span>OUR POINT OF VIEW</span><span>01 — 02</span><span>BUILT WITH INTENTION</span></div>
        </section>

        <section className="rv-disciplines" id="divisions" aria-labelledby="rv-disciplines-title">
          <div className="rv-section-heading">
            <div><p className="eyebrow">WHAT WE DO</p><h2 id="rv-disciplines-title">Two ways to make<br /><em>progress.</em></h2></div>
            <p>Some challenges need a stronger story. Others need a smarter system. We bring both disciplines under one roof.</p>
          </div>
          <div className="rv-discipline-grid">
            {disciplines.map((item) => (
              <article className="rv-discipline-card" key={item.name}>
                <div className="rv-discipline-top"><span>{item.meta}</span><span aria-hidden="true">↗</span></div>
                <div className="rv-discipline-art" aria-hidden="true"><span className="rv-discipline-mark">{item.mark}</span><span className="rv-discipline-orbit" /><span className="rv-discipline-stamp">{item.name === "Design" ? "FORM / FEEL" : "LOGIC / FLOW"}</span></div>
                <div className="rv-discipline-body"><p className="eyebrow">{item.name.toUpperCase()} STUDIO</p><h3>{item.descriptor}</h3><p>{item.description}</p><ul>{item.capabilities.map((capability) => <li key={capability}>{capability}</li>)}</ul><Link href={item.href}>Explore {item.name} services <span aria-hidden="true">↗</span></Link></div>
              </article>
            ))}
          </div>
        </section>

        <section className="rv-services" aria-labelledby="rv-services-title">
          <div className="rv-services-heading"><div><p className="eyebrow">THE WORK, MADE CLEAR</p><h2 id="rv-services-title">Find the right place<br />to <em>start.</em></h2></div><p>Explore our current services, understand what’s included and see pricing before you commit to a conversation.</p></div>
          <div className="rv-services-bottom"><span>DESIGN / TECHNOLOGY / LAUNCH KITS</span><Link className="button button-light" href="/services">Browse all services <span aria-hidden="true">↗</span></Link></div>
        </section>

        <section className="rv-process" id="approach" aria-labelledby="rv-process-title">
          <div className="rv-section-heading"><div><p className="eyebrow">A CLEAR WAY OF WORKING</p><h2 id="rv-process-title">Good work is<br /><em>intentional.</em></h2></div><p>Every project is different. The way we approach it stays clear: understand what matters, agree on the direction, then do the work properly.</p></div>
          <div className="rv-process-list">{process.map(([title, description], index) => <article className="rv-process-step" key={title}><span className="rv-process-index">{String(index + 1).padStart(2, "0")}</span><h3>{title}</h3><p>{description}</p><span className="rv-process-arrow" aria-hidden="true">↗</span></article>)}</div>
        </section>

        <section className="rv-contact" id="contact">
          <div><p className="eyebrow">HAVE SOMETHING IN MIND?</p><h2>Let’s make<br /><em>it matter.</em></h2></div>
          <div className="rv-contact-side"><p>Bring us the idea, the challenge or the thing you’ve been meaning to revisit. We’ll help you work out the next move.</p><Link className="button button-light" href="/services">Start with our services <span aria-hidden="true">↗</span></Link><Link className="rv-contact-link" href="/contact">Or get in touch <span aria-hidden="true">↗</span></Link></div>
          <div className="rv-contact-mark" aria-hidden="true">R.</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
