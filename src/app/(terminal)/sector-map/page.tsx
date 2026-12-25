import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SECTORS = [
  ["XLK", "Technology"],
  ["XLF", "Financials"],
  ["XLE", "Energy"],
  ["XLV", "Health care"],
  ["XLY", "Consumer discretionary"],
  ["XLP", "Consumer staples"],
  ["XLI", "Industrials"],
  ["XLB", "Materials"],
  ["XLU", "Utilities"],
  ["XLRE", "Real estate"],
  ["XLC", "Communication"],
] as const;

export default async function SectorMapPage() {
  const symbols = ["SPY", ...SECTORS.map(([symbol]) => symbol)];
  const result = await financialProviderRouter.quotes(symbols).catch(() => null);
  const bySymbol = new Map((result?.data ?? []).map((quote) => [quote.symbol, quote]));
  const benchmark = bySymbol.get("SPY");
  const rows = SECTORS.flatMap(([symbol, label]) => {
    const quote = bySymbol.get(symbol);
    return quote ? [{ symbol, label, quote }] : [];
  }).sort((a, b) => b.quote.changePercent - a.quote.changePercent);
  const maxAbs = Math.max(0.5, ...rows.map((row) => Math.abs(row.quote.changePercent)));

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Sector Map</h1>
        <p className="muted">
          US sector relative strength today (SPDR sector ETFs vs SPY
          {benchmark
            ? ` ${benchmark.changePercent >= 0 ? "+" : ""}${benchmark.changePercent.toFixed(2)}%`
            : ""}
          ). Tile intensity scales with the daily move.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {rows.map(({ symbol, label, quote }) => {
          const relative = benchmark ? quote.changePercent - benchmark.changePercent : null;
          const intensity = Math.min(1, Math.abs(quote.changePercent) / maxAbs);
          return (
            <article
              key={symbol}
              className="card p-5"
              style={{
                borderColor:
                  quote.changePercent >= 0
                    ? `rgba(34,197,94,${0.25 + intensity * 0.65})`
                    : `rgba(239,68,68,${0.25 + intensity * 0.65})`,
              }}
            >
              <p className="page-kicker">{symbol}</p>
              <h2 className="font-bold">{label}</h2>
              <p className="mt-2">
                <span className={`badge ${quote.changePercent >= 0 ? "badge-buy" : "badge-sell"}`}>
                  {quote.changePercent >= 0 ? "+" : ""}
                  {quote.changePercent.toFixed(2)}%
                </span>{" "}
                <span className="muted">
                  {formatCurrency(quote.price, quote.currency)}
                  {relative !== null
                    ? ` · vs SPY ${relative >= 0 ? "+" : ""}${relative.toFixed(2)}%`
                    : ""}
                </span>
              </p>
              <Link
                className="table-action mt-3"
                href={instrumentHref(symbol, quote.exchange, quote.quoteType).replace(
                  /\/overview$/,
                  "/signal",
                )}
              >
                Signal <ArrowUpRight size={14} />
              </Link>{" "}
              <Link className="table-action mt-3" href={instrumentHref(symbol, quote.exchange, quote.quoteType).replace(/\/overview$/, "/seasonality")}>Seasonality <ArrowUpRight size={14} /></Link>{" "}
              <Link className="table-action mt-3" href={instrumentHref(symbol, quote.exchange, quote.quoteType).replace(/\/overview$/, "/technical")}>Technical <ArrowUpRight size={14} /></Link>
            </article>
          );
        })}
      </section>

      {!rows.length ? (
        <section className="card p-10 text-center muted">
          Sector quotes unavailable right now from the configured providers.
        </section>
      ) : null}
      {result ? (
        <p className="muted">
          Provider: {result.meta.provider} · fetched {result.meta.fetchedAt} · quotations may be delayed ·
          full ranking in{" "}
          <Link className="table-action" href="/rankings?group=sectors">
            Rankings
          </Link>
        </p>
      ) : null}
    </main>
  );
}
