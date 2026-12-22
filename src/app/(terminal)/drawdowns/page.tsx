import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UNIVERSE = [
  "SPY", "QQQ", "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META",
  "TSLA", "AVGO", "AMD", "MU", "NFLX", "JPM", "LLY", "COST",
  "CRM", "ORCL", "QCOM", "AMAT", "PLTR", "COIN", "GLD", "TLT",
] as const;

export default async function DrawdownsPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "5Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 120) return [];
    const last = points[points.length - 1];
    let peak = points[0].close;
    let peakDate = points[0].timestamp.slice(0, 10);
    let maxDrawdownPct = 0;
    for (const point of points) {
      if (point.close > peak) {
        peak = point.close;
        peakDate = point.timestamp.slice(0, 10);
      }
      maxDrawdownPct = Math.min(maxDrawdownPct, (point.close / peak - 1) * 100);
    }
    const currentDrawdownPct = (last.close / peak - 1) * 100;
    const recoveryNeededPct = last.close > 0 ? (peak / last.close - 1) * 100 : 0;
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      peak,
      peakDate,
      currentDrawdownPct,
      maxDrawdownPct,
      recoveryNeededPct,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => a.currentDrawdownPct - b.currentDrawdownPct);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Drawdowns &amp; Recovery</h1>
        <p className="muted">
          Distance from the 5-year closing peak across {UNIVERSE.length} liquid names, deepest first,
          with the worst peak-to-trough drawdown and the gain needed to recover the peak.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · peak {formatCurrency(row.peak, "USD")} ({row.peakDate})</span>
                <p className="muted">
                  Worst 5Y drawdown {row.maxDrawdownPct.toFixed(1)}% · needs +{row.recoveryNeededPct.toFixed(1)}% to recover
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.currentDrawdownPct >= -5 ? "badge-buy" : "badge-sell"}`}>
                  {row.currentDrawdownPct.toFixed(1)}% from peak
                </span>
                <Link className="table-action" href={instrumentHref(row.symbol).replace(/\/overview$/, "/technical")} aria-label={`${row.symbol} technical`}>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </article>
          ))}
          {!rows.length ? <p className="muted">History unavailable right now from the configured providers.</p> : null}
        </div>
      </section>
      {rows.length ? (
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/highs-lows">52W Highs/Lows</Link> and <Link className="table-action" href="/relative-strength">Relative Strength</Link></p>
      ) : null}
    </main>
  );
}
