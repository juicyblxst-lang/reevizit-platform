import { ContentPage } from "../../components/content-page";
import { ConsultationCheckout } from "../../components/consultation-checkout";

export const metadata = {
  title: "Define your solution with Reevizit",
  description: "Share your starting point and prepare for a private consultation to clarify the right solution.",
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
      title={<>Let’s define the<br /><em>right solution.</em></>}
      intro="You’ve identified a promising direction. Share a few details about your goals so our team can prepare for a private consultation and help clarify the scope and next steps."
      backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency}
      backLabel="Back to selection"
      backIconOnly
      className="checkout-page"
    >
      <ConsultationCheckout initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} initialCurrency={initialCurrency} backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency} />
    </ContentPage>
  );
}
