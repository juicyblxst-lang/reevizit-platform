import Link from "next/link";
import { ContentPage } from "../../../components/content-page";

type ServicePageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: ServicePageProps) {
  const { slug } = await params;
  return {
    title: "Service details",
    description: "Service information from Reevizit's published catalogue.",
    alternates: { canonical: `/services/${encodeURIComponent(slug)}` },
  };
}

export default async function ServicePage({ params }: ServicePageProps) {
  await params;
  return (
    <ContentPage
      eyebrow="SERVICE / DETAILS"
      title={<>The right details<br /><em>make the difference.</em></>}
      intro="Service information will appear here when a service has been published in the Reevizit catalogue."
    >
      <section className="service-empty-state">
        <h2>This service is not currently available to view.</h2>
        <p>We do not display unpublished or unverified catalogue entries. You can explore the two divisions or return when the published service catalogue is available.</p>
        <div className="hero-actions"><Link className="button button-dark" href="/#divisions">Explore divisions</Link><Link className="text-link" href="/inquiry">Start an inquiry <span aria-hidden="true">↗</span></Link></div>
      </section>
    </ContentPage>
  );
}
