/**
 * Reevizit display-money policy.
 *
 * Customer-facing prices are always shown without cents/kobo. Indicative USD
 * catalogue prices use $50 upward price anchors; NGN prices use whole naira.
 * Amounts due/paid use whole currency units. These are presentation helpers:
 * never use them to mutate ledger, invoice, provider, or database amounts.
 */
export function roundDisplayPrice(amount, currency) {
  if (!Number.isFinite(amount)) return 0;
  if (currency === "USD") return Math.ceil(amount / 50) * 50;
  return Math.ceil(amount);
}

export function roundDisplayAmount(amount) {
  if (!Number.isFinite(amount)) return 0;
  return Math.ceil(amount);
}

export function formatDisplayMoney(amount, currency, options = {}) {
  const value = options.price ? roundDisplayPrice(amount, currency) : roundDisplayAmount(amount);
  const locale = currency === "USD" ? "en-US" : currency === "NGN" ? "en-NG" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function consultationCommitmentFromDisplayPrice(amount) {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.ceil(roundDisplayAmount(amount) * 0.1);
}
