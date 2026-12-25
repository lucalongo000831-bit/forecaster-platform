/**
 * Company logo for list rows (dashboard, watchlist, portfolio).
 * Logos supplied by the owner live in /public/company-logos; unknown
 * tickers fall back to the initials monogram. Matching is by ticker
 * first, then by company name, so leveraged products named after the
 * underlying (e.g. "ServiceNow Long Leva 2") still get the logo.
 */
const BY_TICKER: Record<string, string> = {
  NVDA: "nvidia", SNDK: "sandisk", INTC: "intel", AAPL: "apple",
  NOW: "servicenow", SIVE: "sivers", "SIVE.ST": "sivers", NBIS: "nebius",
  QCOM: "qualcomm", MRVL: "marvell", ASML: "asml", VRT: "vertiv",
  CRDO: "credo", GOOGL: "google", GOOG: "google", "BRK-B": "berkshire",
  "BRK.B": "berkshire", AVGO: "broadcom",
};
const BY_NAME: [string, string][] = [
  ["nvidia", "nvidia"], ["sandisk", "sandisk"], ["intel", "intel"],
  ["apple", "apple"], ["servicenow", "servicenow"], ["sivers", "sivers"],
  ["nebius", "nebius"], ["qualcomm", "qualcomm"], ["marvell", "marvell"],
  ["asml", "asml"], ["vertiv", "vertiv"], ["credo", "credo"],
  ["alphabet", "google"], ["google", "google"],
  ["berkshire", "berkshire"], ["broadcom", "broadcom"],
];

export function companyLogoSlug(symbol: string, name?: string | null): string | null {
  const ticker = symbol.trim().toUpperCase();
  if (BY_TICKER[ticker]) return BY_TICKER[ticker];
  const haystack = `${name ?? ""} ${symbol}`.toLowerCase();
  for (const [needle, slug] of BY_NAME) if (haystack.includes(needle)) return slug;
  return null;
}

export function CompanyLogo({ symbol, name, className = "table-symbol" }: {
  symbol: string; name?: string | null; className?: string;
}) {
  const slug = companyLogoSlug(symbol, name);
  if (!slug) {
    return <span className={className} aria-hidden>{symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>;
  }
  return (
    <span className={`${className} company-logo`} aria-hidden>
      {/* Owner-supplied logo file; plain img keeps it out of the optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/company-logos/${slug}.jpg`} alt="" loading="lazy" />
    </span>
  );
}
