import { ContentPage } from "../../components/content-page";
import { ConsultationCheckout } from "../../components/consultation-checkout";

export const metadata = {
  title: "Reserve your private consultation",
  description: "Review your selected engagement and reserve a private consultation with Reevizit.",
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ services?: string; packages?: string; currency?: string; division?: string }>;
}) {
  const { services, packages, currency, division } = await searchParams;
  const initialServiceIds = Array.from(new Set((services ?? "").split(",").filter(Boolean)));
  const initialPackageIds = Array.from(new Set((packages ?? "").split(",").filter(Boolean)));
  const initialCurrency = currency === "NGN" ? "NGN" : "USD";

  return (
    <ContentPage
      eyebrow="REEVIZIT / PRIVATE ENGAGEMENT"
      title={<>Reserve your<br /><em>private consultation.</em></>}
      intro="Review your engagement below. Share your details to reserve your 10% kickoff retainer and begin a private conversation about scope and next steps."
      backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency}
      backLabel="Back to selection"
      backIconOnly
      className="checkout-page"
    >
      <ConsultationCheckout initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} initialCurrency={initialCurrency} backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency} />
    </ContentPage>
  );
}
