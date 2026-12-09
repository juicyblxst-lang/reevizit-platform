const CBN_USD_LABEL = "US DOLLAR";
function numericRate(value) {
  const normalized = String(value ?? "").trim().replace(/,/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
function validRateDate(value) {
  const date = String(value ?? "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(date + "T00:00:00.000Z");
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ? null : date;
}
/** Extract the latest CBN USD central rate; reject conflicting same-day rows. */
export function parseCbnUsdNgnCentralRate(rows) {
  if (!Array.isArray(rows)) return null;
  const candidates = rows
    .filter((row) => String(row?.currency ?? "").trim().toUpperCase() === CBN_USD_LABEL)
    .map((row) => ({
      rateDate: validRateDate(row.ratedate),
      buying: numericRate(row.buyingrate),
      rate: numericRate(row.centralrate),
      selling: numericRate(row.sellingrate),
    }))
    .filter((row) => row.rateDate && row.buying && row.rate && row.selling && row.buying <= row.rate && row.rate <= row.selling);
  if (!candidates.length) return null;
  const latestDate = candidates.reduce((latest, row) => row.rateDate > latest ? row.rateDate : latest, candidates[0].rateDate);
  const latestRows = candidates.filter((row) => row.rateDate === latestDate);
  const distinct = new Set(latestRows.map((row) => [row.buying, row.rate, row.selling].join("|")));
  if (distinct.size !== 1) return null;
  return { rateDate: latestDate, rate: latestRows[0].rate };
}
