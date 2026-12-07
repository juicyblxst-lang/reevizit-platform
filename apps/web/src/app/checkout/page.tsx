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
      eyebrow="CONSULTATION CHECKOUT"
      title={<>A clear next step.<br /><em>A real conversation.</em></>}
      intro="Review your selection, see the consultation commitment and choose your preferred payment method."
    >
      <ConsultationCheckout initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} initialCurrency={initialCurrency} />
    </ContentPage>
  );
}
