import Link from "next/link";
import { ContentPage } from "../../components/content-page";

export const metadata = {
  title: "Design",
  description: "Explore Reevizit's design capabilities.",
};

export default function DesignPage() {
  return (
    <ContentPage
      eyebrow="DIVISION 01 / DESIGN"
      title={<>Make your brand<br /><em>mean something.</em></>}
      intro="We bring clarity and character to the way a business looks, communicates and shows up across digital touchpoints."
    >
      <section className="content-grid" aria-label="Design capabilities">
        <article><span>01</span><h2>Visual identity</h2><p>Build a recognizable visual language that gives your business a consistent presence.</p></article>
        <article><span>02</span><h2>Digital experiences</h2><p>Shape clear, considered experiences for the places where people meet your brand online.</p></article>
        <article><span>03</span><h2>Creative execution</h2><p>Bring ideas into the world with thoughtful creative direction and practical execution.</p></article>
      </section>
      <div className="content-cta"><p>Have a design project in mind?</p><Link className="button button-dark" href="/inquiry">Tell us about it <span aria-hidden="true">↗</span></Link></div>
    </ContentPage>
  );
}
