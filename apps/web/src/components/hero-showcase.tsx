"use client";

import { useEffect, useState } from "react";

const slides = [
  { number: "01", name: "CARDS & PAYMENTS", title: "A better way to pay.", description: "A considered card experience, from the first touch to the final tap." },
  { number: "02", name: "MOBILE BANKING", title: "Your money, in motion.", description: "Move money, make deposits and stay close to every transaction." },
];

export function HeroShowcase() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setActive((current) => (current + 1) % slides.length), 7000);
    return () => window.clearInterval(timer);
  }, []);

  const slide = slides[active];

  return (
    <section className="rv-home-hero" aria-labelledby="rv-home-title">
      <div className="rv-home-inner">
        <div className="rv-home-intro">
          <p className="rv-home-kicker"><span /> CREATIVE & TECHNOLOGY FOR GLOBAL CONSUMER FINANCE</p>
          <h1 id="rv-home-title">Build today.<br /><em>For Tomorrow.</em></h1>
          <div className="rv-home-intro-bottom">
            <p>The decisions you make today shape what comes next. Get the design, branding and technology you need to bring your vision to the world.</p>
            <a className="rv-home-cta" href="/services">GET STARTED <span aria-hidden="true">↗</span></a>
          </div>
        </div>

        <div className="rv-showcase" aria-roledescription="carousel" aria-label="Consumer finance brand experiences">
          <div className="rv-showcase-window">
            <div className={`rv-showcase-track ${active === 1 ? "is-second" : ""}`}>
              <article className="rv-showcase-slide rv-card-slide" aria-label="Cards and payments brand experience">
                <div className="rv-slide-copy">
                  <span className="rv-slide-index">01 / 02 — CONSUMER PAYMENTS</span>
                  <div>
                    <p className="rv-slide-brand">MORROW<span>®</span></p>
                    <h2>A little more<br />life in every<br /><em>transaction.</em></h2>
                    <p className="rv-slide-caption">A card made for wherever life takes you.</p>
                  </div>
                  <span className="rv-slide-foot">DESIGNED FOR THE EVERYDAY / 2026</span>
                </div>
                <div className="rv-card-stage" aria-hidden="true">
                  <div className="rv-card-orbit rv-card-orbit-one" />
                  <div className="rv-card-orbit rv-card-orbit-two" />
                  <div className="rv-payment-note"><span className="rv-payment-dot" /> PAYMENT APPROVED <strong>₦24,500</strong><small>THE CORNER STORE · JUST NOW</small></div>
                  <div className="rv-bank-card">
                    <div className="rv-bank-card-top"><span>MORROW</span><span>DEBIT</span></div>
                    <div className="rv-chip"><i /><i /><i /><i /></div>
                    <div className="rv-card-number">•••• &nbsp; •••• &nbsp; •••• &nbsp; 2048</div>
                    <div className="rv-bank-card-bottom"><span>EVERYDAY ACCOUNT</span><b>VISA</b></div>
                  </div>
                  <div className="rv-card-shadow" />
                  <span className="rv-stage-coordinate">06° 27′ 11.0″ N</span>
                </div>
              </article>

              <article className="rv-showcase-slide rv-app-slide" aria-label="Mobile banking brand experience">
                <div className="rv-slide-copy">
                  <span className="rv-slide-index">02 / 02 — DIGITAL BANKING</span>
                  <div>
                    <p className="rv-slide-brand">MORROW<span>®</span></p>
                    <h2>Your money.<br />Your move.<br /><em>Your moment.</em></h2>
                    <p className="rv-slide-caption">Banking that keeps up with real life.</p>
                  </div>
                  <span className="rv-slide-foot">ONE APP. MORE POSSIBILITIES. / 2026</span>
                </div>
                <div className="rv-app-stage" aria-hidden="true">
                  <div className="rv-app-glow" />
                  <div className="rv-phone">
                    <div className="rv-phone-island" />
                    <div className="rv-app-top"><span>MORROW</span><span className="rv-app-avatar">A</span></div>
                    <div className="rv-app-greeting">GOOD AFTERNOON, AMARA</div>
                    <div className="rv-app-balance-label">TOTAL BALANCE</div>
                    <div className="rv-app-balance">₦ 2,480,500<span>.00</span></div>
                    <div className="rv-app-actions">
                      <span><b>↗</b>Send</span><span><b>＋</b>Add</span><span><b>⇄</b>Exchange</span>
                    </div>
                    <div className="rv-app-activity-head"><strong>Recent activity</strong><small>SEE ALL</small></div>
                    <div className="rv-transaction"><i className="rv-transaction-icon">↗</i><span><b>Transfer to Tobi</b><small>Today · 2:41 PM</small></span><strong>− ₦45,000</strong></div>
                    <div className="rv-transaction"><i className="rv-transaction-icon is-orange">＋</i><span><b>Money added</b><small>Today · 11:08 AM</small></span><strong className="is-credit">+ ₦150,000</strong></div>
                    <div className="rv-app-nav"><span>⌂</span><span>▤</span><span>◉</span><span>☻</span></div>
                  </div>
                  <div className="rv-transfer-toast"><span>✓</span><div><b>Transfer successful</b><small>Your money got there.</small></div></div>
                </div>
              </article>
            </div>
          </div>
          <div className="rv-showcase-controls">
            <div className="rv-showcase-label"><span>EXPERIENCE</span><strong>{slide.number} — {slide.name}</strong></div>
            <div className="rv-showcase-nav">
              <span className="rv-showcase-count">0{active + 1} <i>/</i> 02</span>
              <button type="button" aria-label="Show cards and payments" aria-pressed={active === 0} onClick={() => setActive(0)}>←</button>
              <button type="button" aria-label="Show mobile banking" aria-pressed={active === 1} onClick={() => setActive(1)}>→</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
