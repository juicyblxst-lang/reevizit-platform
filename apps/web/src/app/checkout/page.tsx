import "./checkout-refined.css";
import { ContentPage } from "../../components/content-page";
import { ConsultationCheckout } from "../../components/consultation-checkout";

export const metadata = {
  title: "Secure your consultation",
  description: "Confirm your selection, tell us about your project and secure your private consultation with Reevizit.",
};

type PriceSnapshotLine = { id: string; min: number; max: number; currency: "NGN" | "USD" };

function parsePriceSnapshot(value?: string): PriceSnapshotLine[] {
  if (!value || value.length > 12000) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length > 30) return [];
    return parsed.filter((item): item is PriceSnapshotLine =>
      item && typeof item.id === "string" &&
      Number.isFinite(item.min) && Number.isFinite(item.max) &&
      item.min >= 0 && item.max >= item.min &&
      (item.currency === "NGN" || item.currency === "USD")
    );
  } catch { return []; }
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ services?: string; packages?: string; currency?: string; priceSnapshot?: string; retryReference?: string }>;
}) {
  const { services, packages, currency, priceSnapshot, retryReference } = await searchParams;
  const initialServiceIds = Array.from(new Set((services ?? "").split(",").filter(Boolean)));
  const initialPackageIds = Array.from(new Set((packages ?? "").split(",").filter(Boolean)));
  const initialCurrency = currency === "NGN" ? "NGN" : "USD";
  const initialPriceSnapshot = parsePriceSnapshot(priceSnapshot);

  return (
    <ContentPage
      eyebrow="REEVIZIT / PRIVATE ENGAGEMENT"
      title="Almost there."
      intro="Confirm your selection, tell us what you’re building, and secure your private consultation."
      className="checkout-page checkout-page-refined"
    >
      <ConsultationCheckout
        initialServiceIds={initialServiceIds}
        initialPackageIds={initialPackageIds}
        initialPriceSnapshot={initialPriceSnapshot}
        retryReference={retryReference ?? ""}
      />
    </ContentPage>
  );
}
