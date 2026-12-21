import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Growth / turnaround candidates screened for a return to annual profit:
// latest reported net income > 0 after a loss-making prior year.
// Statements come from the existing provider router (6h fresh cache).
const CANDIDATES = [
  "PLTR", "CRWD", "DDOG", "NET", "SNOW", "MDB", "ZS", "TEAM",
  "SHOP", "UBER", "ABNB", "COIN", "RBLX", "U", "AI", "SMCI",
];

interface BreakevenRow {
  symbol: string;
  name: string;
  price: number | null;
  currency: string;
  href: string;
  latestYear: string;
  latestIncome: number;
  priorYear: string;
  priorIncome: number;
  revenue: number | null;
  status: "breakeven" | "profitable" | "loss";
}

function value(values: Record<string, number | null>, keys: string[]) {
  for (const key of keys) {
    const found = values[key];
    if (typeof found === "number" && Number.isFinite(found)) return found;
  }
  return null;
}

async function loadRow(symbol: string): Promise<BreakevenRow | null> {
  const [quote, statements] = await Promise.all([
    financialProviderRouter.quote(symbol).catch(() => null),
    financialProviderRouter.statements(symbol, "income", "annual", 4).catch(() => null),
  ]);
  const periods = [...(statements?.data ?? [])]
    .filter((statement) => value(statement.values, ["netIncome", "netIncomeCommonStockholders"]) !== null)
    .sort((a, b) => b.fiscalDate.localeCompare(a.fiscalDate));
  const latest = periods[0];
  const prior = periods[1];
  if (!latest || !prior) return null;
  const latestIncome = value(latest.values, ["netIncome", "netIncomeCommonStockholders"])!;
  const priorIncome = value(prior.values, ["netIncome", "netIncomeCommonStockholders"])!;
  return {
    symbol,
    name: quote?.data.name ?? symbol,
    price: quote?.data.price ?? null,
    currency: quote?.data.currency ?? latest.reportedCurrency ?? "USD",
    href: instrumentHref(symbol, quote?.data.exchange, quote?.data.quoteType),
    latestYear: latest.fiscalDate.slice(0, 4),
    latestIncome,
    priorYear: prior.fiscalDate.slice(0, 4),
    priorIncome,
    revenue: value(latest.values, ["revenue", "totalRevenue"]),
    status: latestIncome > 0 && priorIncome <= 0 ? "breakeven" : latestIncome > 0 ? "profitable" : "loss",
  };
}

export default async function BreakevenPage() {
  const settled = await Promise.allSettled(CANDIDATES.map(loadRow));
  const rows = settled
    .flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []))
    .sort((a, b) => {
      const rank = { breakeven: 0, profitable: 1, loss: 2 } as const;
      return rank[a.status] - rank[b.status] || b.latestIncome - a.latestIncome;
    });
  const breakeven = rows.filter((row) => row.status === "breakeven");

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Breakeven</h1>
        <p className="muted">
          Companies that just returned to annual profit: latest net income
          positive after a loss-making prior year. Screened{" "}
          {rows.length}/{CANDIDATES.length} candidates with reported statements;{" "}
          {breakeven.length} at breakeven now.
        </p>
      </header>

      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Instrument</th>
              <th>Name</th>
              <th>Price</th>
              <th>Status</th>
              <th>Net income (latest)</th>
              <th>Net income (prior)</th>
              <th>Revenue (latest)</th>
              <th>Fundamentals</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.symbol}>
                <td>
                  <Link className="table-symbol" href={row.href}>
                    {row.symbol}
                  </Link>
                </td>
                <td>{row.name}</td>
                <td>{row.price ? formatCurrency(row.price, row.currency) : "—"}</td>
                <td>
                  <span
                    className={`badge ${row.status === "loss" ? "badge-sell" : "badge-buy"}`}
                  >
                    {row.status === "breakeven"
                      ? "Just profitable"
                      : row.status === "profitable"
                        ? "Profitable"
                        : "Still loss-making"}
                  </span>
                </td>
                <td>
                  {formatCurrency(row.latestIncome, row.currency, 0)} ({row.latestYear})
                </td>
                <td>
                  {formatCurrency(row.priorIncome, row.currency, 0)} ({row.priorYear})
                </td>
                <td>
                  {row.revenue !== null
                    ? formatCurrency(row.revenue, row.currency, 0)
                    : "—"}
                </td>
                <td>
                  <Link
                    className="table-action"
                    href={row.href.replace(/\/overview$/, "/fundamentals")}
                  >
                    Open <ArrowUpRight size={14} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? (
          <div className="p-10 text-center muted">
            Income statements unavailable right now from the configured
            providers — nothing is estimated or invented here.
          </div>
        ) : null}
      </section>
    </main>
  );
}
