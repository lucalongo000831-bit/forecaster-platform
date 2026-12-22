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

export default async function VolatilityPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "6M", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = result.value.data.points.filter((point) => point.close > 0);
    if (points.length < 30) return [];
    const price = points[points.length - 1].close;
    const trueRanges = points.slice(-14).map((point, i, window) => {
      const prevClose = i === 0 ? points[points.length - 15]?.close ?? point.close : window[i - 1].close;
      return Math.max(point.high - point.low, Math.abs(point.high - prevClose), Math.abs(point.low - prevClose));
    });
    const atr = trueRanges.reduce((sum, value) => sum + value, 0) / trueRanges.length;
    const returns = points.slice(1).map((point, i) => Math.log(point.close / points[i].close));
    const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
    const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, returns.length - 1);
    const realizedVol = Math.sqrt(variance) * Math.sqrt(252) * 100;
    const recentReturns = returns.slice(-20);
    const recentMean = recentReturns.reduce((sum, value) => sum + value, 0) / recentReturns.length;
    const recentVariance = recentReturns.reduce((sum, value) => sum + (value - recentMean) ** 2, 0) / Math.max(1, recentReturns.length - 1);
    const vol20 = Math.sqrt(recentVariance) * Math.sqrt(252) * 100;
    return [{
      symbol: UNIVERSE[index],
      price,
      atrPct: (atr / price) * 100,
      atr,
      realizedVol,
      vol20,
      volRatio: realizedVol > 0 ? vol20 / realizedVol : null,
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.atrPct - a.atrPct);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Volatility &amp; ATR</h1>
        <p className="muted">
          ATR(14) as a share of price for position sizing, 6-month realized volatility and the
          20-day volatility regime versus it, ranked by ATR% across {UNIVERSE.length} liquid names.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · ATR {formatCurrency(row.atr, "USD")} ({row.atrPct.toFixed(2)}%)</span>
                <p className="muted">
                  Realized vol 6M {row.realizedVol.toFixed(1)}% · 20D {row.vol20.toFixed(1)}%
                  {row.volRatio !== null ? ` · regime ${row.volRatio >= 1.25 ? "expanding" : row.volRatio <= 0.8 ? "contracting" : "normal"} (${row.volRatio.toFixed(2)}x)` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.atrPct >= 3 ? "badge-sell" : "badge-buy"}`}>{row.atrPct.toFixed(2)}%</span>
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
        <p className="muted">Provider: {rows[0].provider} · size positions with the planner in <Link className="table-action" href="/trend">Trend &amp; RSI</Link> instruments</p>
      ) : null}
    </main>
  );
}
