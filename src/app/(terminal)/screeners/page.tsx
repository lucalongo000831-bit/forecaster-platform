import Link from "next/link";
import { ArrowUpRight, Gauge, Layers, TrendingUp } from "lucide-react";

import { formatCurrency } from "@/lib";
import { financialDataService } from "@/services";
import type { SearchInstrument } from "@/types";

const screeners = [
  {
    title: "Seasonality",
    description: "Historical seasonal patterns for every instrument in the universe.",
    icon: TrendingUp,
    section: "seasonality",
  },
  {
    title: "Momentum",
    description: "Overbought and oversold conditions across the search universe.",
    icon: Gauge,
    section: "overbought-oversold",
  },
  {
    title: "Combo",
    description: "Combined seasonality and momentum signal for each instrument.",
    icon: Layers,
    section: "signal",
  },
];

function sectionHref(row: SearchInstrument, section: string) {
  return row.href.replace(/\/overview$/, `/${section}`);
}

export default async function ScreenersPage() {
  const rows = await financialDataService.getSearchUniverse();
  const first = rows[0];

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Screeners</h1>
        <p className="muted">
          Screen the universe by seasonality, momentum and combined signal.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {screeners.map(({ title, description, icon: Icon, section }) => (
          <article key={title} className="card p-5">
            <Icon size={22} />
            <h2 className="mt-3 font-bold">{title}</h2>
            <p className="muted mt-1">{description}</p>
            {first ? (
              <Link className="table-action mt-4" href={sectionHref(first, section)}>
                Open screener <ArrowUpRight size={14} />
              </Link>
            ) : null}
          </article>
        ))}
      </section>

      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Instrument</th>
              <th>Name</th>
              <th>Type</th>
              <th>Last price</th>
              <th>Seasonality</th>
              <th>Momentum</th>
              <th>Signal</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.symbol}-${row.venue}`}>
                <td>
                  <Link className="table-symbol" href={row.href}>
                    {row.symbol}
                  </Link>
                </td>
                <td>{row.name}</td>
                <td>
                  <span className="badge">{row.type}</span>
                </td>
                <td>{row.price ? formatCurrency(row.price, row.currency) : "—"}</td>
                <td>
                  <Link className="table-action" href={sectionHref(row, "seasonality")}>
                    Seasonality <ArrowUpRight size={14} />
                  </Link>
                </td>
                <td>
                  <Link
                    className="table-action"
                    href={sectionHref(row, "overbought-oversold")}
                  >
                    Momentum <ArrowUpRight size={14} />
                  </Link>
                </td>
                <td>
                  <Link className="table-action" href={sectionHref(row, "signal")}>
                    Signal <ArrowUpRight size={14} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
