import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UNIVERSE = [
  "QQQ", "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA",
  "AVGO", "AMD", "MU", "NFLX", "JPM", "LLY", "COST", "CRM",
  "ORCL", "QCOM", "AMAT", "PLTR", "COIN", "XOM", "GLD", "TLT",
] as const;

function pct(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function periodReturn(closes: number[], sessions: number) {
  if (closes.length <= sessions) return null;
  const past = closes[closes.length - 1 - sessions];
  return past > 0 ? (closes[closes.length - 1] / past - 1) * 100 : null;
}

export default async function RelativeStrengthPage() {
  const [benchmark, ...settled] = await Promise.allSettled([
    financialProviderRouter.chart("SPY", "1Y", "1d"),
    ...UNIVERSE.map((symbol) => financialProviderRouter.chart(symbol, "1Y", "1d")),
  ]);
  const spyCloses = benchmark.status === "fulfilled"
    ? benchmark.value.data.points.map((point) => point.close).filter((value) => value > 0)
    : [];
  const spy = { m1: periodReturn(spyCloses, 21), m3: periodReturn(spyCloses, 63), m6: periodReturn(spyCloses, 126) };
  const rows = settled.flatMap((result, index) => {
    if (result.status !== "fulfilled") return [];
    const closes = result.value.data.points.map((point) => point.close).filter((value) => value > 0);
    const m1 = periodReturn(closes, 21);
    const m3 = periodReturn(closes, 63);
    const m6 = periodReturn(closes, 126);
    if (m3 === null || spy.m3 === null) return [];
    return [{
      symbol: UNIVERSE[index],
      price: closes[closes.length - 1],
      m1, m3, m6,
      rs3: m3 - spy.m3,
      rs6: m6 !== null && spy.m6 !== null ? m6 - spy.m6 : null,
      provider: result.value.meta.provider,
    }];
  }).sort((a, b) => b.rs3 - a.rs3);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Relative Strength vs SPY</h1>
        <p className="muted">
          1/3/6-month returns and excess return versus SPY
          {spy.m3 !== null ? ` (SPY 3M ${pct(spy.m3)}${spy.m6 !== null ? ` · 6M ${pct(spy.m6)}` : ""})` : ""},
          ranked by 3-month relative strength across {UNIVERSE.length} liquid names.
        </p>
      </header>
      <section className="card p-5">
        <div className="grid gap-2">
          {rows.map((row) => (
            <article key={row.symbol} className="flex items-center justify-between gap-3">
              <div>
                <strong>{row.symbol}</strong>{" "}
                <span className="muted">{formatCurrency(row.price, "USD")} · 1M {row.m1 === null ? "—" : pct(row.m1)} · 3M {pct(row.m3)} · 6M {row.m6 === null ? "—" : pct(row.m6)}</span>
                <p className="muted">RS vs SPY: 3M {pct(row.rs3)}{row.rs6 !== null ? ` · 6M ${pct(row.rs6)}` : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${row.rs3 >= 0 ? "badge-buy" : "badge-sell"}`}>{pct(row.rs3)}</span>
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
        <p className="muted">Provider: {rows[0].provider} · trend state in <Link className="table-action" href="/trend">Trend &amp; RSI</Link> and <Link className="table-action" href="/rankings">Rankings</Link></p>
      ) : null}
    </main>
  );
}
