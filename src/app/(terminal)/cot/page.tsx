import Link from "next/link";

import { cftcAdapter, cftcDatasetRegistry } from "@/providers/data-v2/intelligence-adapters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Dataset = keyof typeof cftcDatasetRegistry;

const DATASETS: Record<Dataset, string> = {
  legacyFuturesOnly: "Legacy — futures only",
  disaggregatedFuturesOnly: "Disaggregated — futures only",
  tradersInFinancialFuturesOnly: "Traders in Financial Futures",
};

interface CotRow {
  market: string;
  date: string;
  openInterest: number | null;
  specLong: number | null;
  specShort: number | null;
  commLong: number | null;
  commShort: number | null;
}

function num(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = Number(row[key]);
    if (row[key] !== undefined && Number.isFinite(value)) return value;
  }
  return null;
}

function parse(row: Record<string, unknown>): CotRow | null {
  const market = String(row.market_and_exchange_names ?? row.contract_market_name ?? "");
  if (!market) return null;
  return {
    market,
    date: String(row.report_date_as_yyyy_mm_dd ?? "").slice(0, 10),
    openInterest: num(row, ["open_interest_all"]),
    // Legacy: non-commercial = speculators, commercial = hedgers.
    // Disaggregated/TFF fall back to managed-money / leveraged-funds fields.
    specLong: num(row, ["noncomm_positions_long_all", "m_money_positions_long_all", "lev_money_positions_long"]),
    specShort: num(row, ["noncomm_positions_short_all", "m_money_positions_short_all", "lev_money_positions_short"]),
    commLong: num(row, ["comm_positions_long_all", "prod_merc_positions_long", "dealer_positions_long_all"]),
    commShort: num(row, ["comm_positions_short_all", "prod_merc_positions_short", "dealer_positions_short_all"]),
  };
}

function fmt(value: number | null) {
  return value === null ? "—" : value.toLocaleString("en-US");
}

function net(long: number | null, short: number | null) {
  return long === null || short === null ? null : long - short;
}

export default async function CotPage({
  searchParams,
}: {
  searchParams: Promise<{ dataset?: string; q?: string }>;
}) {
  const params = await searchParams;
  const dataset: Dataset =
    params.dataset && params.dataset in DATASETS
      ? (params.dataset as Dataset)
      : "legacyFuturesOnly";
  const query = (params.q ?? "").trim().toLowerCase();

  const result = await cftcAdapter.latest(dataset, 500).catch(() => null);
  const all = (result?.data ?? []).flatMap((row) => {
    const parsed = parse(row as Record<string, unknown>);
    return parsed ? [parsed] : [];
  });
  // Keep only the most recent report date present in the payload.
  const latestDate = all.map((row) => row.date).sort().at(-1) ?? "";
  const rows = all
    .filter((row) => row.date === latestDate)
    .filter((row) => !query || row.market.toLowerCase().includes(query))
    .sort((a, b) => Math.abs(net(b.specLong, b.specShort) ?? 0) - Math.abs(net(a.specLong, a.specShort) ?? 0))
    .slice(0, 80);

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">COT Reports</h1>
        <p className="muted">
          CFTC Commitment of Traders positioning
          {latestDate ? `, report date ${latestDate}` : ""}. Speculator net =
          non-commercial long − short; commercial net is the hedge side.
          {query ? ` Filtered by “${params.q}”.` : ""}
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {(Object.entries(DATASETS) as Array<[Dataset, string]>).map(([key, label]) => (
          <Link
            key={key}
            href={`/cot?dataset=${key}`}
            className="card p-5"
            aria-current={key === dataset ? "page" : undefined}
          >
            <h2 className="font-bold">{label}</h2>
            <p className="muted mt-1">CFTC public reporting dataset {cftcDatasetRegistry[key]}</p>
          </Link>
        ))}
      </section>

      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Market</th>
              <th>Open interest</th>
              <th>Speculator long</th>
              <th>Speculator short</th>
              <th>Speculator net</th>
              <th>Net / OI</th>
              <th>Commercial net</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const specNet = net(row.specLong, row.specShort);
              const commNet = net(row.commLong, row.commShort);
              const ratio =
                specNet !== null && row.openInterest
                  ? (specNet / row.openInterest) * 100
                  : null;
              return (
                <tr key={row.market}>
                  <td>{row.market}</td>
                  <td>{fmt(row.openInterest)}</td>
                  <td>{fmt(row.specLong)}</td>
                  <td>{fmt(row.specShort)}</td>
                  <td>
                    <span className={`badge ${(specNet ?? 0) >= 0 ? "badge-buy" : "badge-sell"}`}>
                      {specNet === null ? "—" : `${specNet >= 0 ? "+" : ""}${fmt(specNet)}`}
                    </span>
                  </td>
                  <td>{ratio === null ? "—" : `${ratio.toFixed(1)}%`}</td>
                  <td>{commNet === null ? "—" : `${commNet >= 0 ? "+" : ""}${fmt(commNet)}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length ? (
          <div className="p-10 text-center muted">
            CFTC positioning unavailable right now — no values are estimated.
            Try another dataset above.
          </div>
        ) : null}
      </section>
      <p className="muted">
        Source: CFTC public reporting (publicreporting.cftc.gov), cached by
        the Friday provider gateway. Weekly data, published with a lag.
        {latestDate ? ` Latest report in this view: ${latestDate}; positions are as of that date, not live.` : " No current report date is available."}
      </p>
    </main>
  );
}
