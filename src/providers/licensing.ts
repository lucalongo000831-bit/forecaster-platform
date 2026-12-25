import "server-only";
import { getServerEnvironment } from "@/schemas/env";
import type { ProviderName } from "./types";

/**
 * Commercial-display gate (audit 2026-12-22).
 * Personal/self-serve plans of Yahoo (no official API), FMP, EODHD,
 * Massive, Finnhub and Alpha Vantage do NOT grant display to other
 * users or redistribution. In commercial mode a provider is usable
 * only when the operator has explicitly declared, per provider, that
 * a display/redistribution licence is in place
 * (FRIDAY_LICENSED_PROVIDERS=massive,fmp,...). Official public
 * sources (SEC EDGAR filings, ESEF) remain usable with fair access.
 * Twelve Data is allowed only when explicitly declared licensed (Venture/external-display or equivalent written agreement). CoinGecko paid plans include commercial display with attribution,
 * so it is allowed in commercial mode only in "pro" API mode.
 */
const PUBLIC_SOURCES: ReadonlySet<ProviderName> = new Set(["sec-edgar", "esef"]);

export function isCommercialMode() {
  return getServerEnvironment().FRIDAY_DATA_USE_MODE === "commercial";
}
export function isFreeMode() {
  return getServerEnvironment().FRIDAY_DATA_USE_MODE === "free";
}

export function isProviderLicensedForUse(provider: ProviderName): boolean {
  const env = getServerEnvironment();
  if (env.FRIDAY_DATA_USE_MODE === "private") return true;
  // Free mode: zero-cost legal stack only (official public sources).
  // Every vendor free tier is personal/internal-use; prices are shown
  // solely via branded TradingView widgets, never through these APIs.
  if (env.FRIDAY_DATA_USE_MODE === "free") return PUBLIC_SOURCES.has(provider);
  if (PUBLIC_SOURCES.has(provider)) return true;
  if (provider === "coingecko") return env.COINGECKO_API_MODE === "pro" && Boolean(env.COINGECKO_API_KEY);
  const licensed = new Set((env.FRIDAY_LICENSED_PROVIDERS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean));
  return licensed.has(provider);
}

export function licensedOnly<T extends { name: ProviderName }>(adapters: T[]): T[] {
  return adapters.filter((adapter) => isProviderLicensedForUse(adapter.name));
}
