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

function bandwidthAt(closes: number[], end: number) {
  const window = closes.slice(end - 19, end + 1);
  const mean = window.reduce((sum, value) => sum + value, 0) / window.length;
  const variance = window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / window.length;
  const sd = Math.sqrt(variance);
  return { mean, upper: mean + 2 * sd, lower: mean - 2 * sd, bandwidthPct: mean > 0 ? (4 * sd / mean) * 100 : 0 };
}

export default async function BollingerPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 80) return [];
    const closes = points.map((point) => point.close);
    const last = points[points.length - 1];
    const current = bandwidthAt(closes, closes.length - 1);
    const history: number[] = [];
    for (let end = 19; end < closes.length; end += 1) history.push(bandwidthAt(closes, end).bandwidthPct);
    const percentile = history.filter((value) => value <= current.bandwidthPct).length / history.length * 100;
    const percentB = current.upper > current.lower
      ? (last.close - current.lower) / (current.upper - current.lower) : 0.5;
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      upper: current.upper,
      lower: current.lower,
      bandwidthPct: current.bandwidthPct,
      percentile,
      percentB,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => a.percentile - b.percentile);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Bollinger Squeeze</h1>
        <p className="muted">
          Bollinger Bands (20, 2σ) across {UNIVERSE.length} liquid names, tightest first: bandwidth
          percentile over the past year flags squeezes, %B shows where price sits inside the bands.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · %B {row.percentB.toFixed(2)}</span>
                <p className="muted">
                  Bands {formatCurrency(row.lower, "USD")} – {formatCurrency(row.upper, "USD")} · bandwidth {row.bandwidthPct.toFixed(1)}%
                  {row.percentile <= 10 ? " · squeeze" : row.percentB > 1 ? " · above upper band" : row.percentB < 0 ? " · below lower band" : ""}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.percentile <= 10 ? "badge-buy" : "badge-sell"}`}>
                  bw p{row.percentile.toFixed(0)}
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/volatility">Volatility &amp; ATR</Link> and <Link className="table-action" href="/macd">MACD Momentum</Link></p>
      ) : null}
    </main>
  );
}
