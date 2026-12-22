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

function emaSeries(values: number[], period: number) {
  const k = 2 / (period + 1);
  const out: number[] = [];
  let ema = values[0];
  for (const value of values) {
    ema = value * k + ema * (1 - k);
    out.push(ema);
  }
  return out;
}

export default async function MacdPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 60) return [];
    const closes = points.map((point) => point.close);
    const ema12 = emaSeries(closes, 12);
    const ema26 = emaSeries(closes, 26);
    const macdLine = closes.map((_, i) => ema12[i] - ema26[i]);
    const signalLine = emaSeries(macdLine, 9);
    const last = points[points.length - 1];
    const macd = macdLine[macdLine.length - 1];
    const signal = signalLine[signalLine.length - 1];
    const histogram = macd - signal;
    const prevHistogram = macdLine[macdLine.length - 2] - signalLine[signalLine.length - 2];
    const crossed = prevHistogram <= 0 && histogram > 0 ? "bullish cross"
      : prevHistogram >= 0 && histogram < 0 ? "bearish cross" : null;
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      macdPct: (macd / last.close) * 100,
      histogramPct: (histogram / last.close) * 100,
      crossed,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.histogramPct - a.histogramPct);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">MACD Momentum</h1>
        <p className="muted">
          MACD(12,26,9) histogram as a share of price across {UNIVERSE.length} liquid names, ranked
          strongest to weakest momentum, with fresh signal-line crosses flagged.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · MACD {row.macdPct >= 0 ? "+" : ""}{row.macdPct.toFixed(2)}%</span>
                <p className="muted">
                  {row.crossed ? `Fresh ${row.crossed} · ` : ""}
                  {row.histogramPct > 0 ? "Momentum accelerating up" : "Momentum fading / down"}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.histogramPct >= 0 ? "badge-buy" : "badge-sell"}`}>
                  hist {row.histogramPct >= 0 ? "+" : ""}{row.histogramPct.toFixed(2)}%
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/trend">Trend &amp; RSI</Link> and <Link className="table-action" href="/pivots">Pivot Levels</Link></p>
      ) : null}
    </main>
  );
}
