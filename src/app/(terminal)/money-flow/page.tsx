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

function chaikin(points: { high: number; low: number; close: number; volume: number }[], period: number) {
  const window = points.slice(-period);
  let moneyFlowVolume = 0;
  let volume = 0;
  for (const point of window) {
    const range = point.high - point.low;
    const multiplier = range > 0 ? ((point.close - point.low) - (point.high - point.close)) / range : 0;
    moneyFlowVolume += multiplier * point.volume;
    volume += point.volume;
  }
  return volume > 0 ? moneyFlowVolume / volume : 0;
}

export default async function MoneyFlowPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "6M", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points]
      .filter((point) => point.close > 0 && point.high > 0 && point.low > 0 && point.volume > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 40) return [];
    const last = points[points.length - 1];
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      cmf20: chaikin(points, 20),
      cmf50: chaikin(points, 50),
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.cmf20 - a.cmf20);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Money Flow (CMF)</h1>
        <p className="muted">
          Chaikin Money Flow over 20 sessions across {UNIVERSE.length} liquid names, strongest
          accumulation first, with the 50-session reading for context: above zero money flows in.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · CMF50 {row.cmf50 >= 0 ? "+" : ""}{row.cmf50.toFixed(2)}</span>
                <p className="muted">
                  {row.cmf20 > 0.1 ? "Strong accumulation" : row.cmf20 > 0 ? "Mild accumulation" : row.cmf20 > -0.1 ? "Mild distribution" : "Strong distribution"}
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.cmf20 >= 0 ? "badge-buy" : "badge-sell"}`}>
                  CMF {row.cmf20 >= 0 ? "+" : ""}{row.cmf20.toFixed(2)}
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/volume-spikes">Volume Spikes</Link> and <Link className="table-action" href="/adx">ADX Trend</Link></p>
      ) : null}
    </main>
  );
}
