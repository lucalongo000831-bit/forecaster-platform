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

const RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786] as const;

export default async function FibonacciPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0 && point.high > 0 && point.low > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 80) return [];
    const last = points[points.length - 1];
    let high = points[0];
    let low = points[0];
    for (const point of points) {
      if (point.high > high.high) high = point;
      if (point.low < low.low) low = point;
    }
    const uptrend = high.timestamp >= low.timestamp;
    const range = high.high - low.low;
    if (!(range > 0)) return [];
    const levels = RATIOS.map((ratio) => ({
      name: `${(ratio * 100).toFixed(1)}%`,
      value: uptrend ? high.high - ratio * range : low.low + ratio * range,
    }));
    const nearest = levels.reduce((best, level) =>
      Math.abs(level.value / last.close - 1) < Math.abs(best.value / last.close - 1) ? level : best);
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      uptrend,
      high: high.high,
      low: low.low,
      levels,
      nearestName: nearest.name,
      nearestDistancePct: (nearest.value / last.close - 1) * 100,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => Math.abs(a.nearestDistancePct) - Math.abs(b.nearestDistancePct));

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Fibonacci Retracements</h1>
        <p className="muted">
          52-week swing retracement levels (23.6%–78.6%) across {UNIVERSE.length} liquid names,
          ranked by distance to the nearest level: price at a decision point first.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · {row.uptrend ? "uptrend swing" : "downtrend swing"} {formatCurrency(row.low, "USD")}–{formatCurrency(row.high, "USD")}</span>
                <p className="muted">
                  {row.levels.map((level) => `${level.name} ${formatCurrency(level.value, "USD")}`).join(" · ")}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${Math.abs(row.nearestDistancePct) <= 1 ? "badge-buy" : "badge-sell"}`}>
                  {row.nearestName} {row.nearestDistancePct >= 0 ? "+" : ""}{row.nearestDistancePct.toFixed(2)}%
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/pivots">Pivot Levels</Link> and <Link className="table-action" href="/drawdowns">Drawdowns</Link></p>
      ) : null}
    </main>
  );
}
