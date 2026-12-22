import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UNIVERSE = [
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO",
  "JPM", "LLY", "V", "MA", "COST", "NFLX", "AMD", "CRM",
  "ORCL", "MU", "QCOM", "AMAT", "PLTR", "COIN", "SPY", "QQQ",
] as const;

function pct(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export default async function HighsLowsPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = result.value.data.points;
    if (points.length < 20) return [];
    const last = points[points.length - 1];
    const high52 = Math.max(...points.map((point) => point.high));
    const low52 = Math.min(...points.map((point) => point.low));
    if (!(high52 > low52) || !(last.close > 0)) return [];
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      high52,
      low52,
      fromHigh: (last.close / high52 - 1) * 100,
      fromLow: (last.close / low52 - 1) * 100,
      rangePosition: ((last.close - low52) / (high52 - low52)) * 100,
      provider: result.value.meta.provider,
    }];
  });
  const nearHighs = [...rows].sort((a, b) => b.fromHigh - a.fromHigh).slice(0, 10);
  const nearLows = [...rows].sort((a, b) => a.fromLow - b.fromLow).slice(0, 10);

  const table = (title: string, list: typeof rows, metric: "high" | "low") => (
    <section className="card p-5">
      <h2 className="font-bold">{title}</h2>
      <div className="mt-3 grid gap-2">
        {list.map((row) => (
          <article key={row.symbol} className="flex items-center justify-between gap-3">
            <div>
              <strong>{row.symbol}</strong>{" "}
              <span className="muted">{formatCurrency(row.price, "USD")} · 52w range {row.rangePosition.toFixed(0)}%</span>
              <p className="muted">
                {metric === "high"
                  ? `${pct(row.fromHigh)} from 52w high ${formatCurrency(row.high52, "USD")}`
                  : `${pct(row.fromLow)} above 52w low ${formatCurrency(row.low52, "USD")}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`badge ${metric === "high" ? "badge-buy" : "badge-sell"}`}>
                {pct(metric === "high" ? row.fromHigh : row.fromLow)}
              </span>
              <Link className="table-action" href={instrumentHref(row.symbol).replace(/\/overview$/, "/technical")} aria-label={`${row.symbol} technical`}>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </article>
        ))}
        {!list.length ? <p className="muted">No data right now.</p> : null}
      </div>
    </section>
  );

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">52-Week Highs &amp; Lows</h1>
        <p className="muted">
          Names closest to their 52-week extremes across {UNIVERSE.length} liquid US stocks and ETFs,
          from daily bars of the last year.
        </p>
      </header>
      <section className="grid gap-4 lg:grid-cols-2">
        {table("Near 52-week highs", nearHighs, "high")}
        {table("Near 52-week lows", nearLows, "low")}
      </section>
      {!rows.length ? (
        <section className="card p-10 text-center muted">History unavailable right now from the configured providers.</section>
      ) : (
        <p className="muted">Provider: {rows[0].provider} · wider scans in <Link className="table-action" href="/movers">Top Movers</Link> and <Link className="table-action" href="/rankings">Rankings</Link></p>
      )}
    </main>
  );
}
