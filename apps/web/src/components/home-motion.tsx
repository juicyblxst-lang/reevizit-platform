"use client";

import { useEffect, type ReactNode } from "react";

export function HomeMotion({ children }: { children: ReactNode }) {
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>(
      ".rv-story-panel, .rv-section-heading, .rv-start-card, .rv-process-step, .rv-closing-section"
    );
    if (!("IntersectionObserver" in window)) {
      targets.forEach((target) => target.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.16, rootMargin: "0px 0px -8% 0px" });

    targets.forEach((target, index) => {
      target.style.setProperty("--reveal-order", String(index % 4));
      observer.observe(target);
    });

    return () => observer.disconnect();
  }, []);

  return <div className="rv-motion-root">{children}</div>;
}
