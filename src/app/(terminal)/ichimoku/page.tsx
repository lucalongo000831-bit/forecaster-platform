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

type Point = { timestamp: string; high: number; low: number; close: number };

function midpoint(points: Point[], end: number, period: number) {
  const window = points.slice(end - period + 1, end + 1);
  return (Math.max(...window.map((point) => point.high)) + Math.min(...window.map((point) => point.low))) / 2;
}

export default async function IchimokuPage() {
  const settled = await Promise.allSettled(UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")));
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const points = [...result.value.data.points]
      .filter((point) => point.close > 0 && point.high > 0 && point.low > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (points.length < 90) return [];
    const end = points.length - 1;
    const last = points[end];
    const tenkan = midpoint(points, end, 9);
    const kijun = midpoint(points, end, 26);
    const spanA = (midpoint(points, end - 26, 9) + midpoint(points, end - 26, 26)) / 2;
    const spanB = midpoint(points, end - 26, 52);
    const cloudTop = Math.max(spanA, spanB);
    const cloudBottom = Math.min(spanA, spanB);
    const position = last.close > cloudTop ? "Above cloud" : last.close < cloudBottom ? "Below cloud" : "Inside cloud";
    const distancePct = last.close > cloudTop
      ? (last.close / cloudTop - 1) * 100
      : last.close < cloudBottom ? (last.close / cloudBottom - 1) * 100 : 0;
    return [{
      symbol: UNIVERSE[index],
      price: last.close,
      tenkan,
      kijun,
      cloudTop,
      cloudBottom,
      position,
      distancePct,
      tkBullish: tenkan >= kijun,
      date: last.timestamp.slice(0, 10),
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.distancePct - a.distancePct);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Ichimoku Cloud</h1>
        <p className="muted">
          Ichimoku (9,26,52) across {UNIVERSE.length} liquid names: price versus the cloud,
          Tenkan/Kijun alignment, ranked by distance from the cloud edge.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · cloud {formatCurrency(row.cloudBottom, "USD")}–{formatCurrency(row.cloudTop, "USD")}</span>
                <p className="muted">
                  {row.position} · Tenkan {row.tkBullish ? "above" : "below"} Kijun
                  {` · ${row.date}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.position === "Above cloud" ? "badge-buy" : "badge-sell"}`}>
                  {row.distancePct >= 0 ? "+" : ""}{row.distancePct.toFixed(1)}%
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
        <p className="muted">Provider: {rows[0].provider} · pair with <Link className="table-action" href="/adx">ADX Trend</Link> and <Link className="table-action" href="/trend">Trend &amp; RSI</Link></p>
      ) : null}
    </main>
  );
}
