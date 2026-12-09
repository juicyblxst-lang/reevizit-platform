import { ContentPage } from "../../../components/content-page";
import { PaymentConfirmation } from "../../../components/payment-confirmation";

export const metadata = {
  title: "Payment confirmation",
  description: "Confirm your Reevizit consultation payment.",
};

export default async function PaymentConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const params = await searchParams;
  const reference = params.reference ?? params.trxref ?? "";
  return (
    <ContentPage
      eyebrow=""
      title=""
      intro=""
      className="payment-confirmation-page"
    >
      <PaymentConfirmation reference={reference} />
    </ContentPage>
  );
}
