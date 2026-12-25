import Link from "next/link";
import { ArrowUpRight, CalendarDays, Coins, FileBarChart } from "lucide-react";

import { getMarketCalendar } from "@/services/calendar/calendar-service";
import type { MarketCalendarEvent } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Tab = "earnings" | "dividends";

function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}

function detail(event: MarketCalendarEvent, key: string) {
  const value = event.details[key];
  return typeof value === "number" ? value : null;
}

function fmt(value: number | null, suffix = "") {
  return value === null || !Number.isFinite(value)
    ? "—"
    : `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}${suffix}`;
}

export default async function UpcomingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; days?: string }>;
}) {
  const params = await searchParams;
  const tab: Tab = params.tab === "dividends" ? "dividends" : "earnings";
  const days = [7, 30, 60].includes(Number(params.days)) ? Number(params.days) : 30;

  const now = new Date();
  const from = iso(now);
  const to = iso(new Date(now.getTime() + days * 86_400_000));
  const data = await getMarketCalendar(from, to).catch(() => null);

  const type = tab === "earnings" ? "EARNINGS" : "DIVIDEND";
  const events = (data?.events ?? [])
    .filter((event) => event.type === type && event.date >= from)
    .sort((a, b) => `${a.date}${a.time ?? ""}`.localeCompare(`${b.date}${b.time ?? ""}`));
  const availability = data?.availability[type];

  return (
    <main className="container-shell page-stack">
      <header>
        <p className="page-kicker">Terminal</p>
        <h1 className="page-title">Upcoming</h1>
        <p className="muted">
          Earnings and ex-dividend dates from {from} to {to} ({days} days), checked {from}, from the
          Friday market calendar. Full macro calendar stays in{" "}
          <Link className="table-action" href="/calendar">
            Calendar <ArrowUpRight size={14} />
          </Link>
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <Link href={`/upcoming?tab=earnings&days=${days}`} className="card p-5">
          <FileBarChart size={22} />
          <h2 className="mt-3 font-bold">Earnings</h2>
          <p className="muted mt-1">Expected vs actual EPS and revenue, with surprise.</p>
        </Link>
        <Link href={`/upcoming?tab=dividends&days=${days}`} className="card p-5">
          <Coins size={22} />
          <h2 className="mt-3 font-bold">Dividends</h2>
          <p className="muted mt-1">Ex-dividend dates, amount, yield and payment date.</p>
        </Link>
        <article className="card p-5">
          <CalendarDays size={22} />
          <h2 className="mt-3 font-bold">Window</h2>
          <p className="muted mt-1">
            {[7, 30, 60].map((option) => (
              <Link
                key={option}
                className="table-action"
                href={`/upcoming?tab=${tab}&days=${option}`}
                aria-current={option === days ? "page" : undefined}
              >
                {option}d{" "}
              </Link>
            ))}
          </p>
        </article>
      </section>

      {availability && availability.status !== "AVAILABLE" ? (
        <p className="muted">
          Source status: {availability.status}
          {availability.reason ? ` — ${availability.reason}` : ""}
          {availability.isLastKnownGood ? " (last known good data)" : ""}
        </p>
      ) : null}

      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Company</th>
              {tab === "earnings" ? (
                <>
                  <th>Session</th>
                  <th>EPS est.</th>
                  <th>EPS actual</th>
                  <th>Surprise</th>
                  <th>Revenue est.</th>
                  <th>Revenue actual</th>
                </>
              ) : (
                <>
                  <th>Amount</th>
                  <th>Yield</th>
                  <th>Record date</th>
                  <th>Payment date</th>
                  <th>Frequency</th>
                </>
              )}
              <th>Provider</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const estimatedEps = detail(event, "estimatedEps");
              const actualEps = detail(event, "actualEps");
              const surprise =
                estimatedEps && actualEps !== null
                  ? ((actualEps - estimatedEps) / Math.abs(estimatedEps)) * 100
                  : null;
              return (
                <tr key={event.id}>
                  <td>{event.date}{event.time ? ` · ${event.time}` : ""}</td>
                  <td>
                    <strong>{event.symbol ?? event.company ?? event.title}</strong>
                    {event.company && event.company !== event.symbol ? (
                      <span className="muted"> {event.company}</span>
                    ) : null}
                  </td>
                  {tab === "earnings" ? (
                    <>
                      <td>{String(event.details.session ?? "—")}</td>
                      <td>{fmt(estimatedEps)}</td>
                      <td>{fmt(actualEps)}</td>
                      <td>{surprise === null ? "—" : `${surprise >= 0 ? "+" : ""}${surprise.toFixed(1)}%`}</td>
                      <td>{fmt(detail(event, "estimatedRevenue"))}</td>
                      <td>{fmt(detail(event, "actualRevenue"))}</td>
                    </>
                  ) : (
                    <>
                      <td>{fmt(detail(event, "adjustedAmount") ?? detail(event, "amount"))} {event.currency ?? ""}</td>
                      <td>{fmt(detail(event, "yield"), "%")}</td>
                      <td>{String(event.details.recordDate ?? "—")}</td>
                      <td>{String(event.details.paymentDate ?? "—")}</td>
                      <td>{String(event.details.frequency ?? "—")}</td>
                    </>
                  )}
                  <td><span className="badge module-badge">{event.provider}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!events.length ? (
          <div className="p-10 text-center muted">
            No {tab} events in this window from the configured providers. This can mean a holiday or quiet period, not necessarily missing data.
            {availability?.reason ? ` ${availability.reason}` : ""}
          </div>
        ) : null}
      </section>
    </main>
  );
}
