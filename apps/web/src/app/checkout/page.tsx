import { ContentPage } from "../../components/content-page";
import { ConsultationCheckout } from "../../components/consultation-checkout";

export const metadata = {
  title: "Consultation checkout",
  description: "Secure your Reevizit consultation and take the next step with your selected services.",
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ services?: string; packages?: string; currency?: string }>;
}) {
  const { services, packages, currency } = await searchParams;
  const initialServiceIds = Array.from(new Set((services ?? "").split(",").filter(Boolean)));
  const initialPackageIds = Array.from(new Set((packages ?? "").split(",").filter(Boolean)));
  const initialCurrency = currency === "NGN" ? "NGN" : "USD";

  return (
    <ContentPage
      eyebrow="REEVIZIT / CHECKOUT"
      title={<>Complete your<br /><em>commitment.</em></>}
      intro="Review the amount and complete your 10% consultation commitment."
    >
      <ConsultationCheckout initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} initialCurrency={initialCurrency} />
    </ContentPage>
  );
}
