import { ContentPage } from "../../components/content-page";
import { ConsultationCheckout } from "../../components/consultation-checkout";

export const metadata = {
  title: "Begin your private engagement",
  description: "Review your selected engagement and begin a private consultation with Reevizit.",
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
      title={<>Begin your<br /><em>private engagement.</em></>}
      intro="Review your selected engagement and share a few details so we can understand your requirements and prepare for a private consultation with Reevizit."
      backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency}
      backLabel="Back to selection"
      backIconOnly
      className="checkout-page"
    >
      <ConsultationCheckout initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} initialCurrency={initialCurrency} backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency} />
    </ContentPage>
  );
}
