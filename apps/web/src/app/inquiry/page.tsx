import Link from "next/link";
import { ContentPage } from "../../components/content-page";

export const metadata = {
  title: "Project inquiry",
  description: "Prepare a project inquiry for Reevizit.",
};

export default function InquiryPage() {
  return (
    <ContentPage
      eyebrow="PROJECT INQUIRY"
      title={<>Let's understand<br /><em>what you need.</em></>}
      intro="A useful first conversation starts with a clear picture of the work, the outcome you want and the constraints we should understand."
    >
      <section className="inquiry-steps" aria-label="What to prepare">
        <article><span>01</span><div><h2>Your details</h2><p>Be ready to share your name and email so the team can identify and respond to your request.</p></div></article>
        <article><span>02</span><div><h2>The brief</h2><p>Describe the problem, the service area you have in mind and what a successful outcome would look like.</p></div></article>
        <article><span>03</span><div><h2>Review and next steps</h2><p>Requests are reviewed before any project commitment. A consultation, where needed, is coordinated through WhatsApp.</p></div></article>
      </section>
      <p className="inquiry-status">The secure online inquiry form is part of the next workflow build and is not active on this page yet.</p>
      <div className="content-cta"><p>Not sure which division fits?</p><Link className="text-link" href="/#divisions">Explore Design and Technology <span aria-hidden="true">↗</span></Link></div>
    </ContentPage>
  );
}
