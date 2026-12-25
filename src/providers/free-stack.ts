/** Best zero-cost legal stack (2026-12-23). No free equity/crypto API
 * grants commercial display; free tiers are personal/internal only.
 * Prices therefore come only from branded TradingView widgets (display
 * only, never extracted), everything else from official public sources. */
export const FREE_LEGAL_STACK = [
  { area: "prices/charts display", source: "TradingView free widgets", terms: "Branding/attribution intact; delayed equities; no data extraction or derived calculations" },
  { area: "fundamentals/insider US", source: "SEC EDGAR", terms: "No key; declared User-Agent; <=10 req/s (Friday caps 8/s); bulk/cache" },
  { area: "fundamentals EU", source: "ESEF/XBRL filings", terms: "Public filings, attribution" },
  { area: "positioning", source: "CFTC COT", terms: "Public domain, attribution" },
  { area: "macro EU/FX", source: "ECB Data Portal + Eurostat", terms: "No key; cite ECB; disclose ECB data is free when sold" },
  { area: "macro US", source: "BLS/BEA/EIA/Treasury/Federal Reserve primary; FRED only pre-approved series", terms: "Attribution; FRED third-party series need owner permission" },
  { area: "identity", source: "GLEIF (CC0)", terms: "Attribution; bulk Golden Copy" },
] as const;
export const FREE_STACK_LIMITS = "No licensed real-time/delayed equity or crypto API, no screener/backtest on extracted prices, no news bodies in free mode; those features stay unavailable until a display licence is bought.";
