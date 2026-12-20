import type { ReactNode } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "./site-chrome";

type ContentPageProps = {
  eyebrow: string;
  title: ReactNode;
  intro: string;
  children?: ReactNode;
  className?: string;
  backHref?: string;
  backLabel?: string;
  backIconOnly?: boolean;
  hideBackControl?: boolean;
};

export function ContentPage({ eyebrow, title, intro, children, className, backHref = "/", backLabel = "Back to home", backIconOnly = false, hideBackControl = false }: ContentPageProps) {
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content" className={["content-page", className].filter(Boolean).join(" ")}>
        {!hideBackControl && <Link className="page-back-link page-back-control" href={backHref} aria-label={backLabel} title={backLabel}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>{!backIconOnly && <span className="page-back-label">{backLabel}</span>}</Link>}
        <p className="eyebrow"><span className="eyebrow-line" />{eyebrow}</p>
        <h1>{title}</h1>
        <p className="content-intro">{intro}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
