import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "./site-chrome";

type ContentPageProps = {
  eyebrow: string;
  title: ReactNode;
  intro: string;
  children?: ReactNode;
  className?: string;
};

export function ContentPage({ eyebrow, title, intro, children, className }: ContentPageProps) {
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content" className={["content-page", className].filter(Boolean).join(" ")}>
        <p className="eyebrow"><span className="eyebrow-line" />{eyebrow}</p>
        <h1>{title}</h1>
        <p className="content-intro">{intro}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
