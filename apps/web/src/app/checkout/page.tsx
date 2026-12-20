import { ContentPage } from "../../components/content-page";
import { ConsultationCheckout } from "../../components/consultation-checkout";

export const metadata = {
  title: "Define your solution with Reevizit",
  description: "Share your starting point and prepare for a private consultation to clarify the right solution.",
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
  searchParams: Promise<{ services?: string; packages?: string; currency?: string; division?: string; priceSnapshot?: string; retryReference?: string }>;
}) {
  const { services, packages, currency, division, priceSnapshot, retryReference } = await searchParams;
  const initialServiceIds = Array.from(new Set((services ?? "").split(",").filter(Boolean)));
  const initialPackageIds = Array.from(new Set((packages ?? "").split(",").filter(Boolean)));
  const initialCurrency = currency === "NGN" ? "NGN" : "USD";
  const initialPriceSnapshot = parsePriceSnapshot(priceSnapshot);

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
      <ConsultationCheckout initialServiceIds={initialServiceIds} initialPackageIds={initialPackageIds} initialCurrency={initialCurrency} initialPriceSnapshot={initialPriceSnapshot} retryReference={retryReference ?? ""} backHref={"/services?division=" + (division === "design" || division === "technology" ? division : "all") + "&currency=" + initialCurrency} />
    </ContentPage>
  );
}
