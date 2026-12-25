import Link from "next/link";
import { ArrowDown, Gauge, Layers, TrendingUp } from "lucide-react";

import { ScreenersTable } from "@/components/financial/screeners-table";
import { financialDataService } from "@/services";

const screeners = [
  {
    title: "Seasonality",
    description: "Historical seasonal patterns for every instrument in the universe.",
    icon: TrendingUp,
  },
  {
    title: "Momentum",
    description: "Overbought and oversold conditions across the search universe.",
    icon: Gauge,
  },
  {
    title: "Combo",
    description: "Friday score: momentum, liquidity and day-range position, method shown under the filters.",
    icon: Layers,
  },
];

export default async function ScreenersPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; sort?: string; move?: string; score?: string; page?: string }> }) {
  const [params, rows] = await Promise.all([searchParams, financialDataService.getSearchUniverse()]);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Friday</p>
        <h1 className="page-title">Screeners</h1>
        <p className="muted">
          Search and filter the universe, then open seasonality, momentum or the
          combined signal for the instrument you choose.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {screeners.map(({ title, description, icon: Icon }) => (
          <article key={title} className="card p-5">
            <Icon size={22} />
            <h2 className="mt-3 font-bold">{title}</h2>
            <p className="muted mt-1">{description}</p>
            <Link className="table-action mt-4" href="#screener-universe">
              Choose an instrument below <ArrowDown size={14} />
            </Link>
          </article>
        ))}
      </section>

      <ScreenersTable rows={rows} initialQuery={(params.q ?? "").slice(0, 80)} initialType={params.type ?? "ALL"} initialSort={params.sort ?? "symbol"} initialMove={params.move ?? "all"} initialScore={params.score ?? "all"} initialPage={Math.max(1, Number(params.page) || 1)} />
    </main>
  );
}
