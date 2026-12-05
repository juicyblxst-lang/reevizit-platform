import Link from "next/link";
import { ContentPage } from "../../components/content-page";
import { InquiryForm } from "../../components/inquiry-form";

export const metadata = {
  title: "Project inquiry",
  description: "Send a project inquiry to Reevizit for review.",
};

export default async function InquiryPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; services?: string; packages?: string }>;
}) {
  const { service, services, packages } = await searchParams;
  const initialServiceIds = Array.from(new Set([
    ...(service ? [service] : []),
    ...(services ? services.split(",").filter(Boolean) : []),
  ]));
  const initialPackageIds = Array.from(new Set(packages ? packages.split(",").filter(Boolean) : []));

  return (
    <ContentPage
      eyebrow="PROJECT INQUIRY"
      title={<>Let's understand<br /><em>what you need.</em></>}
      intro="A useful first conversation starts with a clear picture of the work, the outcome you want and the constraints we should understand."
    >
      <InquiryForm initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} />
      <section className="inquiry-steps" aria-label="What happens next">
        <article><span>01</span><div><h2>We review your brief</h2><p>Your inquiry enters a review process. It is not automatically approved or converted into a project.</p></div></article>
        <article><span>02</span><div><h2>We clarify the work</h2><p>If a conversation is needed, consultation coordination happens through WhatsApp after review. There is no calendar booking step.</p></div></article>
        <article><span>03</span><div><h2>We confirm next steps</h2><p>Any quote or commitment-fee instructions are provided only after the appropriate review and approval.</p></div></article>
      </section>
      <div className="content-cta"><p>Not sure which division fits?</p><Link className="text-link" href="/#divisions">Explore Design and Technology <span aria-hidden="true">↗</span></Link></div>
    </ContentPage>
  );
}
