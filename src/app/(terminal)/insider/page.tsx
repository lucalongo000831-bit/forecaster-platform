import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { finnhubCompanyAdapter } from "@/providers/finnhub/company-adapter";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Liquid names screened for insider buying clusters (Finnhub filings,
// same adapter used by the company data bundle; SEC Form 4 fallback lives
// in that bundle). A cluster = 2+ distinct insiders buying the same
// symbol inside the window.
const SYMBOLS = [
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO",
  "JPM", "XOM", "UNH", "HD", "PG", "MA", "COST", "MRK",
];

interface InsiderRow {
  symbol: string;
  name: string;
  date: string;
  filingDate: string | null;
  code: string | null;
  change: number | null;
  price: number | null;
  value: number | null;
}

export default async function InsiderPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const params = await searchParams;
  const days = [30, 90, 180].includes(Number(params.days)) ? Number(params.days) : 90;
  const now = new Date();
  const from = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);

  const settled = await Promise.allSettled(
    SYMBOLS.map(async (symbol) => ({
      symbol,
      transactions: await finnhubCompanyAdapter.getInsiderTransactions(symbol, from, to),
    })),
  );
  const rows: InsiderRow[] = settled.flatMap((result) =>
    result.status === "fulfilled"
      ? result.value.transactions.map((transaction) => ({
          symbol: result.value.symbol,
          name: transaction.name,
          date: transaction.transactionDate ?? transaction.filingDate ?? "",
          filingDate: transaction.filingDate,
          code: transaction.transactionCode,
          change: transaction.change,
          price: transaction.transactionPrice,
          value:
            transaction.change !== null && transaction.transactionPrice !== null
              ? Math.abs(transaction.change) * transaction.transactionPrice
              : null,
        }))
      : [],
  );
  const buys = rows
    .filter((row) => (row.change ?? 0) > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const largest = [...rows]
    .filter((row) => row.value !== null)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    .slice(0, 15);

  const buyersBySymbol = new Map<string, Set<string>>();
  for (const buy of buys) {
    const set = buyersBySymbol.get(buy.symbol) ?? new Set<string>();
    set.add(buy.name);
    buyersBySymbol.set(buy.symbol, set);
  }
  const latestFiled = rows.map((row) => row.filingDate).filter(Boolean).sort().at(-1);
  const clusters = [...buyersBySymbol.entries()]
    .filter(([, buyers]) => buyers.size >= 2)
    .sort((a, b) => b[1].size - a[1].size);

  const table = (title: string, data: InsiderRow[]) => (
    <section className="card overflow-x-auto">
      <h2 className="p-5 font-bold">{title}</h2>
      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Symbol</th>
            <th>Insider</th>
            <th>Code</th>
            <th>Shares Δ</th>
            <th>Price</th>
            <th>Value</th>
            <th>Filed</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={`${row.symbol}-${row.name}-${row.date}-${index}`}>
              <td>{row.date || "—"}</td>
              <td>
                <Link className="table-symbol" href={instrumentHref(row.symbol)}>
                  {row.symbol}
                </Link>
              </td>
              <td>{row.name}</td>
              <td>{row.code ?? "—"}</td>
              <td>
                <span className={`badge ${(row.change ?? 0) >= 0 ? "badge-buy" : "badge-sell"}`}>
                  {row.change === null
                    ? "—"
                    : `${row.change >= 0 ? "+" : ""}${row.change.toLocaleString("en-US")}`}
                </span>
              </td>
              <td>{row.price ? formatCurrency(row.price) : "—"}</td>
              <td>{row.value ? formatCurrency(row.value, "USD", 0) : "—"}</td>
              <td>{row.filingDate ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data.length ? (
        <div className="p-10 text-center muted">
          No filings returned for this window — provider may be unconfigured
          or rate-limited; nothing is estimated.
        </div>
      ) : null}
    </section>
  );

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Insider Tracker</h1>
        <p className="muted">
          Insider filings for {SYMBOLS.length} liquid names, last {days} days:{" "}
          {rows.length} transactions, {buys.length} buys, {clusters.length}{" "}
          buying clusters. Filing window {from} to {to}{latestFiled ? `; latest filing date returned ${latestFiled}` : "; no filing date returned"}. Transaction and filing dates are shown separately because filings can lag trades. Window:{" "}
          {[30, 90, 180].map((option) => (
            <Link key={option} className="table-action" href={`/insider?days=${option}`}>
              {option}d{" "}
            </Link>
          ))}
          · politicians in{" "}
          <Link className="table-action" href="/political-intelligence">
            US Gov Tracker <ArrowUpRight size={14} />
          </Link>
        </p>
      </header>

      {clusters.length ? (
        <section className="grid gap-4 md:grid-cols-3">
          {clusters.map(([symbol, buyers]) => (
            <article key={symbol} className="card p-5">
              <p className="page-kicker">Buying cluster</p>
              <h2 className="font-bold">{symbol}</h2>
              <p className="muted mt-1">
                {buyers.size} distinct insiders buying: {[...buyers].slice(0, 4).join(", ")}
                {buyers.size > 4 ? "…" : ""}
              </p>
            </article>
          ))}
        </section>
      ) : null}

      {table("Largest trades by value", largest)}
      {table("Recent insider buys", buys.slice(0, 30))}
    </main>
  );
}
