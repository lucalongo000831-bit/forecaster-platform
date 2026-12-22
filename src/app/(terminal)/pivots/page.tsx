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

export default async function PivotsPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1M", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0 && point.high > 0 && point.low > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 5) return [];
    const last = points[points.length - 1];
    const prior = points[points.length - 2];
    const pivot = (prior.high + prior.low + prior.close) / 3;
    const range = prior.high - prior.low;
    const levels = [
      { name: "R2", value: pivot + range },
      { name: "R1", value: 2 * pivot - prior.low },
      { name: "Pivot", value: pivot },
      { name: "S1", value: 2 * pivot - prior.high },
      { name: "S2", value: pivot - range },
    ];
    const nearest = levels.reduce((best, level) =>
      Math.abs(level.value / last.close - 1) < Math.abs(best.value / last.close - 1) ? level : best);
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      levels,
      nearestName: nearest.name,
      nearestDistancePct: (nearest.value / last.close - 1) * 100,
      abovePivot: last.close >= pivot,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => Math.abs(a.nearestDistancePct) - Math.abs(b.nearestDistancePct));

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Pivot Levels</h1>
        <p className="muted">
          Classic floor pivots from the prior session (R2/R1/Pivot/S1/S2) across {UNIVERSE.length} liquid
          names, ranked by distance to the nearest level: the closest support or resistance first.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · {row.abovePivot ? "above pivot" : "below pivot"}</span>
                <p className="muted">
                  {row.levels.map((level) => `${level.name} ${formatCurrency(level.value, "USD")}`).join(" · ")}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.nearestDistancePct >= 0 ? "badge-sell" : "badge-buy"}`}>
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/trend">Trend &amp; RSI</Link> and <Link className="table-action" href="/volatility">Volatility &amp; ATR</Link></p>
      ) : null}
    </main>
  );
}
