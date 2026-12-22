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

function pct(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function sma(values: number[], period: number) {
  if (values.length < period) return null;
  return values.slice(-period).reduce((sum, value) => sum + value, 0) / period;
}

function rsi14(closes: number[]) {
  if (closes.length < 15) return null;
  let gain = 0;
  let loss = 0;
  for (let i = closes.length - 14; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gain += diff; else loss -= diff;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

export default async function TrendPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const closes = result.value.data.points.map((point) => point.close).filter((value) => value > 0);
    const price = closes[closes.length - 1];
    const sma50 = sma(closes, 50);
    const sma200 = sma(closes, 200);
    if (!price || sma50 === null) return [];
    return [{
      symbol: UNIVERSE[index],
      price,
      vs50: (price / sma50 - 1) * 100,
      vs200: sma200 === null ? null : (price / sma200 - 1) * 100,
      golden: sma200 === null ? null : sma50 > sma200,
      rsi: rsi14(closes),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.vs50 - a.vs50);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Trend &amp; RSI</h1>
        <p className="muted">
          Distance from the 50- and 200-day moving averages, golden/death cross state and RSI(14)
          across {UNIVERSE.length} liquid names, ranked by strength versus the 50-day.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · vs SMA50 {pct(row.vs50)}{row.vs200 !== null ? ` · vs SMA200 ${pct(row.vs200)}` : ""}</span>
                <p className="muted">
                  {row.golden === null ? "SMA200 unavailable" : row.golden ? "Golden cross (SMA50 above SMA200)" : "Death cross (SMA50 below SMA200)"}
                  {row.rsi !== null ? ` · RSI14 ${row.rsi.toFixed(0)}${row.rsi >= 70 ? " overbought" : row.rsi <= 30 ? " oversold" : ""}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.vs50 >= 0 ? "badge-buy" : "badge-sell"}`}>{pct(row.vs50)}</span>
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
        <p className="muted">Provider: {rows[0].provider} · extremes in <Link className="table-action" href="/highs-lows">52W Highs/Lows</Link> and <Link className="table-action" href="/movers">Top Movers</Link></p>
      ) : null}
    </main>
  );
}
