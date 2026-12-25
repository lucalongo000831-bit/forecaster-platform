import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialProviderRouter } from "@/providers";
import { instrumentHref } from "@/services/yahoo/symbol-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Curated liquid universe: indices, sector ETFs and mega-cap constituents.
// Quotes come from the existing provider router (same source as Discover).
const GROUPS: Record<string, { label: string; symbols: string[] }> = {
  indices: {
    label: "World indices",
    symbols: ["^GSPC", "^IXIC", "^DJI", "^FTSE", "^GDAXI", "^FCHI", "^N225", "^HSI", "FTSEMIB.MI"],
  },
  sectors: {
    label: "US sectors (SPDR)",
    symbols: ["XLK", "XLF", "XLE", "XLV", "XLY", "XLP", "XLI", "XLB", "XLU", "XLRE", "XLC"],
  },
  megacap: {
    label: "Mega-cap constituents",
    symbols: ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "BRK-B", "JPM"],
  },
  semis: {
    label: "Semiconductors",
    symbols: ["NVDA", "AVGO", "AMD", "QCOM", "MU", "AMAT", "LRCX", "KLAC", "MRVL", "ASML"],
  },
};

type SortKey = "change" | "price" | "mcap" | "volume";

export default async function RankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; sort?: string; page?: string }>;
}) {
  const params = await searchParams;
  const groupKey = params.group && GROUPS[params.group] ? params.group : "indices";
  const sort: SortKey = (["change", "price", "mcap", "volume"] as const).includes(
    params.sort as SortKey,
  )
    ? (params.sort as SortKey)
    : "change";
  const group = GROUPS[groupKey]!;

  const result = await financialProviderRouter.quotes(group.symbols).catch(() => null);
  const sortedRows = [...(result?.data ?? [])].sort((a, b) => {
    if (sort === "price") return b.price - a.price;
    if (sort === "mcap") return (b.marketCap ?? 0) - (a.marketCap ?? 0);
    if (sort === "volume") return (b.volume ?? 0) - (a.volume ?? 0);
    return b.changePercent - a.changePercent;
  });
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const page = Math.min(pageCount, Math.max(1, Number(params.page) || 1));
  const rows = sortedRows.slice((page - 1) * pageSize, page * pageSize);

  const sortLink = (key: SortKey, label: string) => (
    <Link
      className="table-action"
      href={`/rankings?group=${groupKey}&sort=${key}&page=1`}
      aria-current={sort === key ? "true" : undefined}
    >
      {label}
      {sort === key ? " ↓" : ""}
    </Link>
  );

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Rankings</h1>
        <p className="muted">
          {group.label}, ranked live. Switch group or sort column — prices may
          be delayed depending on provider.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-4">
        {Object.entries(GROUPS).map(([key, value]) => (
          <Link
            key={key}
            href={`/rankings?group=${key}&sort=${sort}&page=1`}
            className="card p-5"
            aria-current={key === groupKey ? "page" : undefined}
          >
            <h2 className="font-bold">{value.label}</h2>
            <p className="muted mt-1">{value.symbols.length} instruments</p>
          </Link>
        ))}
      </section>

      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Instrument</th>
              <th>Name</th>
              <th>{sortLink("price", "Price")}</th>
              <th>{sortLink("change", "Change %")}</th>
              <th>{sortLink("mcap", "Market cap")}</th>
              <th>{sortLink("volume", "Volume")}</th>
              <th>Venue</th>
              <th>Open</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.symbol}>
                <td>{(page - 1) * pageSize + index + 1}</td>
                <td>
                  <Link
                    className="table-symbol"
                    href={instrumentHref(row.symbol, row.exchange, row.quoteType)}
                  >
                    {row.symbol}
                  </Link>
                </td>
                <td>{row.name}</td>
                <td>{formatCurrency(row.price, row.currency)}</td>
                <td>
                  <span className={`badge ${row.changePercent >= 0 ? "badge-buy" : "badge-sell"}`}>
                    {row.changePercent >= 0 ? "+" : ""}
                    {row.changePercent.toFixed(2)}%
                  </span>
                </td>
                <td>
                  {row.marketCap
                    ? formatCurrency(row.marketCap, row.currency)
                    : "—"}
                </td>
                <td>{row.volume ? row.volume.toLocaleString("en-US") : "—"}</td>
                <td>{row.exchange}</td>
                <td>
                  <Link
                    className="table-action"
                    href={instrumentHref(row.symbol, row.exchange, row.quoteType).replace(
                      /\/overview$/,
                      "/signal",
                    )}
                  >
                    Signal <ArrowUpRight size={14} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? (
          <div className="p-10 text-center muted">
            Quotes unavailable right now from the configured providers.
          </div>
        ) : null}
      </section>
      <nav className="flex flex-wrap items-center gap-3" aria-label="Rankings pages">
        <span className="muted">Page {page} of {pageCount} · {sortedRows.length} instruments</span>
        {page > 1 ? <Link className="table-action" href={`/rankings?group=${groupKey}&sort=${sort}&page=${page - 1}`}>Previous</Link> : null}
        {page < pageCount ? <Link className="table-action" href={`/rankings?group=${groupKey}&sort=${sort}&page=${page + 1}`}>Next</Link> : null}
      </nav>
      {result ? (
        <p className="muted">
          Provider: {result.meta.provider} · fetched {result.meta.fetchedAt} · quotations may be delayed; one provider snapshot is used for the whole table.
        </p>
      ) : null}
    </main>
  );
}
