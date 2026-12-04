import Link from "next/link";
import { ContentPage } from "../../components/content-page";

export const metadata = {
  title: "Technology",
  description: "Explore Reevizit's technology capabilities.",
};

export default function TechnologyPage() {
  return (
    <ContentPage
      eyebrow="DIVISION 02 / TECHNOLOGY"
      title={<>Build what moves<br /><em>you forward.</em></>}
      intro="We use technology to solve practical business problems, connect useful systems and turn ideas into dependable digital products."
    >
      <section className="content-grid" aria-label="Technology capabilities">
        <article><span>01</span><h2>Web platforms</h2><p>Plan and build purposeful web experiences that make it easier for people to engage with your business.</p></article>
        <article><span>02</span><h2>Software systems</h2><p>Develop software around real workflows, operational needs and the way your business works.</p></article>
        <article><span>03</span><h2>Digital products</h2><p>Shape useful digital products from early concept through considered implementation.</p></article>
      </section>
      <div className="content-cta"><p>Have a technology project in mind?</p><Link className="button button-dark" href="/inquiry">Tell us about it <span aria-hidden="true">↗</span></Link></div>
    </ContentPage>
  );
}
