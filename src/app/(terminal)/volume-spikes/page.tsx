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

export default async function VolumeSpikesPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "3M", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = result.value.data.points.filter((point) => point.close > 0 && point.volume > 0);
    if (points.length < 25) return [];
    const last = points[points.length - 1];
    const prev = points[points.length - 2];
    const prior = points.slice(-21, -1);
    const avgVolume = prior.reduce((sum, point) => sum + point.volume, 0) / prior.length;
    if (!(avgVolume > 0)) return [];
    const range = last.high - last.low;
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      change: (last.close / prev.close - 1) * 100,
      gap: (last.open / prev.close - 1) * 100,
      volume: last.volume,
      avgVolume,
      ratio: last.volume / avgVolume,
      closePosition: range > 0 ? ((last.close - last.low) / range) * 100 : 50,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.ratio - a.ratio);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Volume Spikes &amp; Gaps</h1>
        <p className="muted">
          Latest session volume versus its 20-day average, overnight gap and close position in the
          day range, ranked by volume ratio across {UNIVERSE.length} liquid names.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · {pct(row.change)} · gap {pct(row.gap)}</span>
                <p className="muted">
                  Volume {(row.volume / 1_000_000).toFixed(1)}M vs 20D avg {(row.avgVolume / 1_000_000).toFixed(1)}M
                  {` · close at ${row.closePosition.toFixed(0)}% of day range · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.ratio >= 1.5 ? "badge-buy" : "badge-sell"}`}>{row.ratio.toFixed(2)}x</span>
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
        <p className="muted">Provider: {rows[0].provider} · price extremes in <Link className="table-action" href="/movers">Top Movers</Link> and <Link className="table-action" href="/volatility">Volatility &amp; ATR</Link></p>
      ) : null}
    </main>
  );
}
