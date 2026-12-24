"use client";

import { useEffect, useState } from "react";

const projects = [
  { name: "Morrow", category: "DIGITAL BANKING", title: "Money, in a new light.", visual: "morrow", label: "01" },
  { name: "Aster", category: "PAYMENT CULTURE", title: "Made for movement.", visual: "aster", label: "02" },
  { name: "Northstar", category: "FINANCIAL WELLNESS", title: "A clearer direction.", visual: "northstar", label: "03" },
  { name: "Forma", category: "WEALTH & INVESTING", title: "A different perspective.", visual: "forma", label: "04" },
  { name: "Morrow", category: "CARD EXPERIENCES", title: "Everyday, elevated.", visual: "card", label: "05" },
];

export function HeroShowcase() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setActive((current) => (current + 1) % projects.length), 5200);
    return () => window.clearInterval(timer);
  }, []);

  const ordered = [-2, -1, 0, 1, 2].map((offset) => {
    const index = (active + offset + projects.length) % projects.length;
    return { ...projects[index], offset };
  });

  return (
    <section className="rv-home-hero" aria-labelledby="rv-home-title">
      <div className="rv-home-intro">
        <p className="rv-home-kicker">INDEPENDENT CREATIVE & TECHNOLOGY STUDIO</p>
        <h1 id="rv-home-title">Build today. <em>For Tomorrow.</em></h1>
        <p className="rv-home-subtitle">We shape the brands and digital experiences moving finance forward.</p>
      </div>

      <div className="rv-editorial-carousel" aria-label="Selected creative work">
        <div className="rv-editorial-track">
          {ordered.map((project) => (
            <article
              key={project.offset}
              className={`rv-editorial-card rv-visual-${project.visual} rv-card-position-${project.offset}`}
              aria-hidden={project.offset !== 0}
            >
              <div className="rv-editorial-art">
                {project.visual === "morrow" && <><div className="rv-morrow-arch" /><div className="rv-morrow-object" /><span className="rv-art-wordmark">morrow</span></>}
                {project.visual === "aster" && <><div className="rv-aster-disc" /><div className="rv-aster-line" /><span className="rv-aster-word">A / S</span></>}
                {project.visual === "northstar" && <><div className="rv-north-orbit" /><div className="rv-north-star">✳</div><span className="rv-north-word">NORTHSTAR</span></>}
                {project.visual === "forma" && <><div className="rv-forma-sculpture" /><div className="rv-forma-shadow" /><span className="rv-forma-word">FORMA.</span></>}
                {project.visual === "card" && <><div className="rv-hero-card"><span>MORROW</span><i>◈</i><b>2048</b></div><span className="rv-card-caption">A MORE HUMAN KIND OF MONEY.</span></>}
                <div className="rv-editorial-overlay">
                  <span>{project.category}</span>
                  <h2>{project.title}</h2>
                  <small>{project.name}®</small>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="rv-editorial-bottom">
        <span>SELECTED DIRECTIONS / 2026</span>
        <div className="rv-editorial-pagination" aria-label="Carousel controls">
          <span>0{active + 1} <i>/</i> 0{projects.length}</span>
          <button type="button" aria-label="Previous project" onClick={() => setActive((active - 1 + projects.length) % projects.length)}>←</button>
          <button type="button" aria-label="Next project" onClick={() => setActive((active + 1) % projects.length)}>→</button>
        </div>
      </div>
    </section>
  );
}
