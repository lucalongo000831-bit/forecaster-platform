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

export default async function StochasticPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "6M", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0 && point.high > 0 && point.low > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 30) return [];
    const kSeries: number[] = [];
    for (let end = 13; end < points.length; end += 1) {
      const window = points.slice(end - 13, end + 1);
      const highest = Math.max(...window.map((point) => point.high));
      const lowest = Math.min(...window.map((point) => point.low));
      kSeries.push(highest > lowest ? (points[end].close - lowest) / (highest - lowest) * 100 : 50);
    }
    const k = kSeries[kSeries.length - 1];
    const dWindow = kSeries.slice(-3);
    const d = dWindow.reduce((sum, value) => sum + value, 0) / dWindow.length;
    const prevK = kSeries[kSeries.length - 2];
    const prevDWindow = kSeries.slice(-4, -1);
    const prevD = prevDWindow.reduce((sum, value) => sum + value, 0) / prevDWindow.length;
    const crossed = prevK <= prevD && k > d ? "bullish cross"
      : prevK >= prevD && k < d ? "bearish cross" : null;
    const last = points[points.length - 1];
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      k,
      d,
      crossed,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => a.k - b.k);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Stochastic Oscillator</h1>
        <p className="muted">
          Stochastic (14,3) %K/%D across {UNIVERSE.length} liquid names, most oversold first:
          below 20 oversold, above 80 overbought, fresh %K/%D crosses flagged.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · %D {row.d.toFixed(0)}</span>
                <p className="muted">
                  {row.crossed ? `Fresh ${row.crossed} · ` : ""}
                  {row.k < 20 ? "Oversold" : row.k > 80 ? "Overbought" : "Neutral zone"}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.k < 20 ? "badge-buy" : row.k > 80 ? "badge-sell" : "badge-buy"}`}>
                  %K {row.k.toFixed(0)}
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/trend">Trend &amp; RSI</Link> and <Link className="table-action" href="/macd">MACD Momentum</Link></p>
      ) : null}
    </main>
  );
}
