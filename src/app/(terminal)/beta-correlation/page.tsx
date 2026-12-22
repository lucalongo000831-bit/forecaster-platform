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
  "ORCL", "MU", "QCOM", "AMAT", "PLTR", "COIN", "GLD", "QQQ",
] as const;

function dailyReturns(points: { timestamp: string; close: number }[]) {
  const returns = new Map<string, number>();
  const sorted = [...points].filter((point) => point.close > 0)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  for (let index = 1; index < sorted.length; index += 1) {
    returns.set(sorted[index].timestamp.slice(0, 10), sorted[index].close / sorted[index - 1].close - 1);
  }
  return { returns, last: sorted[sorted.length - 1] };
}

export default async function BetaCorrelationPage() {
  const [spyResult, ...settled] = await Promise.allSettled([
    financialProviderRouter.chart("SPY", "6M", "1d"),
    ...UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "6M", "1d")),
  ]);
  const spy = spyResult.status === "fulfilled" ? dailyReturns(spyResult.value.data.points) : null;

  const rows = !spy ? [] : settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const { returns, last } = dailyReturns(result.value.data.points);
    const pairs = [...returns.entries()].flatMap(([date, value]) => {
      const market = spy.returns.get(date);
      return market === undefined ? [] : [{ value, market }];
    });
    if (pairs.length < 60 || !last) return [];
    const mean = pairs.reduce((sum, pair) => sum + pair.value, 0) / pairs.length;
    const marketMean = pairs.reduce((sum, pair) => sum + pair.market, 0) / pairs.length;
    let covariance = 0;
    let variance = 0;
    let marketVariance = 0;
    for (const pair of pairs) {
      covariance += (pair.value - mean) * (pair.market - marketMean);
      variance += (pair.value - mean) ** 2;
      marketVariance += (pair.market - marketMean) ** 2;
    }
    if (!(variance > 0) || !(marketVariance > 0)) return [];
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      beta: covariance / marketVariance,
      correlation: covariance / Math.sqrt(variance * marketVariance),
      sessions: pairs.length,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.beta - a.beta);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Beta &amp; Correlation vs SPY</h1>
        <p className="muted">
          Six months of daily returns versus SPY, ranked by beta: how much each name amplifies
          market moves and how tightly it follows them, across {UNIVERSE.length} liquid names.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · correlation {row.correlation.toFixed(2)}</span>
                <p className="muted">
                  {row.beta >= 1.3 ? "High-beta amplifier" : row.beta >= 0.8 ? "Market-like sensitivity" : row.beta >= 0 ? "Defensive versus SPY" : "Moves against SPY"}
                  {` · ${row.sessions} sessions · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.beta >= 1 ? "badge-buy" : "badge-sell"}`}>β {row.beta.toFixed(2)}</span>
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/relative-strength">Relative Strength</Link> and <Link className="table-action" href="/volatility">Volatility &amp; ATR</Link></p>
      ) : null}
    </main>
  );
}
