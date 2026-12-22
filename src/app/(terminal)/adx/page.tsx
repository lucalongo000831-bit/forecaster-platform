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

export default async function AdxPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points].filter((point) => point.close > 0 && point.high > 0 && point.low > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 60) return [];
    const period = 14;
    let trSum = 0;
    let plusDmSum = 0;
    let minusDmSum = 0;
    const dxSeries: number[] = [];
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      const prev = points[i - 1];
      const upMove = point.high - prev.high;
      const downMove = prev.low - point.low;
      const plusDm = upMove > downMove && upMove > 0 ? upMove : 0;
      const minusDm = downMove > upMove && downMove > 0 ? downMove : 0;
      const tr = Math.max(point.high - point.low, Math.abs(point.high - prev.close), Math.abs(point.low - prev.close));
      if (i <= period) {
        trSum += tr;
        plusDmSum += plusDm;
        minusDmSum += minusDm;
        if (i < period) continue;
      } else {
        trSum = trSum - trSum / period + tr;
        plusDmSum = plusDmSum - plusDmSum / period + plusDm;
        minusDmSum = minusDmSum - minusDmSum / period + minusDm;
      }
      if (!(trSum > 0)) continue;
      const plusDi = plusDmSum / trSum * 100;
      const minusDi = minusDmSum / trSum * 100;
      const diSum = plusDi + minusDi;
      if (!(diSum > 0)) continue;
      dxSeries.push(Math.abs(plusDi - minusDi) / diSum * 100);
      if (i === points.length - 1) {
        const adxWindow = dxSeries.slice(-period);
        const adx = adxWindow.reduce((sum, value) => sum + value, 0) / adxWindow.length;
        return [{
          symbol: UNIVERSE[index],
          price: point.close,
          adx,
          plusDi,
          minusDi,
          date: point.timestamp.slice(0, 10),
          provider: result.value.meta.provider,
        }];
      }
    }
    return [];
  }).sort((a, b) => b.adx - a.adx);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">ADX Trend Strength</h1>
        <p className="muted">
          ADX(14) with +DI/−DI across {UNIVERSE.length} liquid names, strongest trend first:
          above 25 a real trend, above 40 a strong one, below 20 range-bound.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · +DI {row.plusDi.toFixed(0)} / −DI {row.minusDi.toFixed(0)}</span>
                <p className="muted">
                  {row.adx >= 40 ? "Strong trend" : row.adx >= 25 ? "Trending" : row.adx >= 20 ? "Trend forming" : "Range-bound"}
                  {row.plusDi >= row.minusDi ? " · buyers in control" : " · sellers in control"}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.plusDi >= row.minusDi ? "badge-buy" : "badge-sell"}`}>
                  ADX {row.adx.toFixed(0)}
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
