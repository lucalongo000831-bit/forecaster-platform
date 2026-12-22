import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UNIVERSE = [
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "BRK-B", "LLY",
  "JPM", "V", "UNH", "XOM", "MA", "COST", "HD", "PG", "JNJ", "ABBV",
  "BAC", "NFLX", "CRM", "AMD", "ORCL", "CVX", "WMT", "MRK", "PEP", "KO",
  "ADBE", "CSCO", "ACN", "MCD", "TMO", "ABT", "LIN", "DHR", "TXN", "QCOM",
  "INTU", "AMGN", "HON", "IBM", "CAT", "GE", "MU", "AMAT", "PLTR", "COIN",
] as const;

type Quote = NonNullable<Awaited<ReturnType<typeof financialProviderRouter.quotes>>>["data"][number];

function pct(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function rangePosition(quote: Quote) {
  if (quote.dayLow === null || quote.dayHigh === null || quote.dayHigh <= quote.dayLow) return null;
  return Math.min(100, Math.max(0, ((quote.price - quote.dayLow) / (quote.dayHigh - quote.dayLow)) * 100));
}

function MoversTable({ title, rows, metric }: { title: string; rows: Quote[]; metric: "change" | "volume" }) {
  return (
    <section className="card p-5">
      <h2 className="font-bold">{title}</h2>
      <div className="mt-3 grid gap-2">
        {rows.map((quote) => {
          const position = rangePosition(quote);
          return (
            <article key={quote.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{quote.symbol}</strong>{" "}
                <span className="muted">{quote.name}</span>
                <p className="muted">
                  {formatCurrency(quote.price, quote.currency)}
                  {position !== null ? ` · day range ${position.toFixed(0)}%` : ""}
                  {metric === "volume" && quote.volume !== null
                    ? ` · vol ${(quote.volume / 1_000_000).toFixed(1)}M`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${quote.changePercent >= 0 ? "badge-buy" : "badge-sell"}`}>
                  {pct(quote.changePercent)}
                </span>
                <Link
                  className="table-action"
                  href={instrumentHref(quote.symbol, quote.exchange, quote.quoteType).replace(/\/overview$/, "/signal")}
                  aria-label={`${quote.symbol} signal`}
                >
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </article>
          );
        })}
        {!rows.length ? <p className="muted">No data right now.</p> : null}
      </div>
    </section>
  );
}

export default async function MoversPage() {
  const result = await financialProviderRouter.quotes([...UNIVERSE]).catch(() => null);
  const quotes = result?.data ?? [];
  const sorted = [...quotes].sort((a, b) => b.changePercent - a.changePercent);
  const gainers = sorted.slice(0, 10);
  const losers = sorted.slice(-10).reverse();
  const active = [...quotes]
    .filter((quote) => quote.volume !== null)
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
    .slice(0, 10);
  const advancing = quotes.filter((quote) => quote.changePercent > 0).length;
  const declining = quotes.filter((quote) => quote.changePercent < 0).length;
  const average = quotes.length
    ? quotes.reduce((sum, quote) => sum + quote.changePercent, 0) / quotes.length
    : null;

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Top Movers</h1>
        <p className="muted">
          Daily gainers, losers and most active names across {UNIVERSE.length} liquid US stocks.
          {quotes.length
            ? ` Breadth: ${advancing} advancing · ${declining} declining${average !== null ? ` · average ${pct(average)}` : ""}.`
            : ""}
        </p>
      </header>

      <section className="grid gap-4 lg:grid-cols-3">
        <MoversTable title="Top gainers" rows={gainers} metric="change" />
        <MoversTable title="Top losers" rows={losers} metric="change" />
        <MoversTable title="Most active" rows={active} metric="volume" />
      </section>

      {!quotes.length ? (
        <section className="card p-10 text-center muted">
          Quotes unavailable right now from the configured providers.
        </section>
      ) : null}
      {result ? (
        <p className="muted">
          Provider: {result.meta.provider} · fetched {result.meta.fetchedAt} · wider scans in{" "}
          <Link className="table-action" href="/screeners">Screeners</Link> and{" "}
          <Link className="table-action" href="/rankings">Rankings</Link>
        </p>
      ) : null}
    </main>
  );
}
