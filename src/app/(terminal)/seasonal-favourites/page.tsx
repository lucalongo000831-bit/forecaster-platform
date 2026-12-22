import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { getSeasonalityAnalysis } from "@/services/analysis/seasonality-service";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UNIVERSE = [
  "SPY", "QQQ", "AAPL", "MSFT", "NVDA", "AMZN", "META", "TSLA",
  "AMD", "MU", "AVGO", "NFLX", "JPM", "XOM", "GLD", "TLT",
] as const;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function pct(value: number | null) {
  return value === null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export default async function SeasonalFavouritesPage() {
  const now = new Date();
  const month = now.getUTCMonth() + 1;
  const nextMonth = month === 12 ? 1 : month + 1;
  const settled = await Promise.allSettled(
    UNIVERSE.map((symbol) => getSeasonalityAnalysis(symbol, { windows: ["20Y"], includeCycles: false, includeCorrelations: false })),
  );
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const analysis = result.value;
    const current = analysis.monthly.find((bucket) => bucket.key === month);
    const next = analysis.monthly.find((bucket) => bucket.key === nextMonth);
    if (!current) return [];
    return [{ symbol: UNIVERSE[index], current, next, years: analysis.availableYears, provider: analysis.provider }];
  }).sort((a, b) => (b.current.mean ?? -Infinity) - (a.current.mean ?? -Infinity));

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Seasonal Favourites</h1>
        <p className="muted">
          Historical {MONTHS[month - 1]} tendency over up to 20 years across {UNIVERSE.length} liquid names,
          ranked by average monthly return. Descriptive only — past seasonality is not a forecast.
        </p>
      </header>

      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{MONTHS[month - 1]} avg {pct(row.current.mean)} · median {pct(row.current.median)}</span>
                <p className="muted">
                  Hit rate {row.current.hitRate === null ? "—" : `${(row.current.hitRate * 100).toFixed(0)}%`}
                  {row.next ? ` · ${MONTHS[nextMonth - 1]} avg ${pct(row.next.mean)}` : ""}
                  {` · ${row.years} years · ${row.provider}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${(row.current.mean ?? 0) >= 0 ? "badge-buy" : "badge-sell"}`}>{pct(row.current.mean)}</span>
                <Link className="table-action" href={instrumentHref(row.symbol).replace(/\/overview$/, "/seasonality")} aria-label={`${row.symbol} seasonality`}>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </article>
          ))}
          {!rows.length ? <p className="muted">Seasonality data unavailable right now from the configured providers.</p> : null}
        </div>
      </section>

      <p className="muted">
        Full curves, monthly heatmap and correlated years per instrument via the arrow links, or scan wider in{" "}
        <Link className="table-action" href="/screeners">Screeners</Link>.
      </p>
    </main>
  );
}
