import Link from "next/link";
import { ContentPage } from "../../components/content-page";

export const metadata = {
  title: "Contact",
  description: "Get in touch with Reevizit about a project.",
};

export default function ContactPage() {
  return (
    <ContentPage
      eyebrow="CONTACT / START A CONVERSATION"
      title={<>Every good project<br /><em>starts somewhere.</em></>}
      intro="Tell us what you are working on, what you want to improve or the idea you are ready to explore."
    >
      <section className="contact-information">
        <div><span className="eyebrow">THE NEXT STEP</span><h2>Share the brief.</h2><p>Project inquiries are reviewed by our team. We will use the details you provide to understand the request and determine the appropriate next step.</p><Link className="button button-dark" href="/inquiry">Start an inquiry <span aria-hidden="true">↗</span></Link></div>
        <p className="contact-note">Direct email, phone, WhatsApp and office details are not published here because verified public contact information has not yet been configured.</p>
      </section>
    </ContentPage>
  );
}
