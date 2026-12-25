import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, PieChart, Star } from "lucide-react";
import { headers } from "next/headers";
import { MainPriceChart } from "@/components/charts/lightweight/lightweight-financial-charts";
import { DashboardAutoRefresh } from "@/components/financial/dashboard-auto-refresh";
import { CompanyLogo } from "@/components/financial/company-logo";
import { formatCurrency, formatPercent, instrumentPath } from "@/lib";
import { getCurrentUser } from "@/lib/server/auth";
import { withServerTimeout } from "@/lib/server/promise-timeout";
import { isDatabaseConfigured } from "@/db";
import { financialProviderRouter } from "@/providers";
import { listPortfolios, listWatchlists } from "@/services/account";
import { isDeterministicE2EProviderEnabled } from "@/providers/testing/deterministic-e2e-provider";
import type { AccountPortfolio, TimePoint } from "@/types";

type CurrentUser = Awaited<ReturnType<typeof getCurrentUser>>;

async function GreetingName({ userPromise }: { userPromise: Promise<CurrentUser> }) {
  const user = await userPromise;
  const greeting = user?.name?.trim().split(/\s+/)[0];
  return greeting ? `, ${greeting}` : null;
}

/** Portfolio value over time: current holdings priced on each past close. */
async function portfolioSeries(portfolio: AccountPortfolio | undefined): Promise<TimePoint[]> {
  const positions = (portfolio?.positions ?? []).filter((position) => position.quantity !== 0).slice(0, 12);
  if (!positions.length) return [];
  const histories = await Promise.all(positions.map(async (position) => {
    const chart = await withServerTimeout(
      financialProviderRouter.analyticsChart(position.symbol, "6M", "1d"),
      3_000,
      "Portfolio history exceeded the interactive budget",
    ).catch(() => null);
    return { quantity: position.quantity, points: chart?.data.points ?? [] };
  }));
  const totals = new Map<string, number>();
  for (const { quantity, points } of histories) {
    for (const point of points) {
      if (!Number.isFinite(point.close)) continue;
      const day = point.timestamp.slice(0, 10);
      totals.set(day, (totals.get(day) ?? 0) + quantity * point.close);
    }
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label, value }));
}

function DashboardFallback() {
  return <><div className="soft-card h-80 animate-pulse"/><div className="soft-card h-64 animate-pulse"/></>;
}

async function DashboardContent({ userPromise }: { userPromise: Promise<CurrentUser> }) {
  const user = await userPromise;
  const privateData = user && isDatabaseConfigured()
    ? await Promise.all([listPortfolios(user.id), listWatchlists(user.id)])
        .then(([portfolios, lists]) => ({ portfolios, lists }))
        .catch(() => null)
    : null;
  const portfolio = privateData?.portfolios[0];
  const history = await portfolioSeries(portfolio).catch(() => []);
  // Honest fallback when price history is unavailable: cost basis vs current
  // value, so the portfolio chart never silently disappears.
  const costBasis = (portfolio?.positions ?? []).reduce((sum, position) => sum + position.quantity * position.averagePrice, 0);
  const series = history.length > 1 ? history
    : portfolio?.totalMarketValue != null && costBasis > 0
      ? [{ label: "Cost basis", value: costBasis }, { label: "Now", value: portfolio.totalMarketValue }]
      : history;
  const seen = new Set<string>();
  const watchlist = (privateData?.lists.flatMap((list) => list.items) ?? []).filter((item) => {
    if (seen.has(item.symbol)) return false;
    seen.add(item.symbol);
    return true;
  });

  return <>
    <section className="card chart-card p-5 md:p-7">
      <div className="section-row">
        <div>
          <span className="page-kicker">Portfolio</span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">
            {portfolio?.totalMarketValue != null ? `${formatCurrency(portfolio.totalMarketValue, portfolio.baseCurrency, 0)}${portfolio.valuationPartial ? " · partial" : ""}` : portfolio ? "Valuation unavailable" : "No portfolio yet"}
          </h2>
          <p className="muted mt-1 text-xs">
            {portfolio
              ? `${portfolio.unrealizedPnl != null ? formatCurrency(portfolio.unrealizedPnl, portfolio.baseCurrency, 0) : "Unavailable"} unrealized · ${formatCurrency(portfolio.realizedPnl, portfolio.baseCurrency, 0)} realized · current holdings, last 6 months`
              : user ? "Create a portfolio to see its performance here." : "Sign in to see your portfolio performance here."}
          </p>
        </div>
        <Link className="button-outline" href={portfolio || user ? "/portfolio" : "/login"}>
          {portfolio ? "Open portfolio" : user ? "Create portfolio" : "Sign in"} <ArrowRight size={16}/>
        </Link>
      </div>
      {series.length > 1
        ? <MainPriceChart data={series} referenceValue={portfolio?.totalMarketValue ?? undefined} currency={portfolio?.baseCurrency}/>
        : <div className="dashboard-empty"><PieChart size={22}/><p>{portfolio?.positions.length ? "Price history is unavailable right now — retry shortly." : portfolio ? "Add positions to draw the performance chart." : "Your portfolio chart will appear here."}</p></div>}
    </section>

    <section className="card watchlist-card overflow-hidden">
      <div className="watchlist-head"><div><span className="page-kicker">Watchlist</span><h2>Your stocks</h2></div><Star size={18}/></div>
      {watchlist.length ? watchlist.map((row) => (
        <Link href={instrumentPath({ market: row.market || "market", symbol: row.symbol }, "overview")} key={row.symbol} className="watchlist-row">
          <CompanyLogo symbol={row.symbol} name={row.name} className="watchlist-symbol"/>
          <div><strong>{row.symbol}</strong><small>{row.name}</small></div>
          <div>
            <strong>{row.price === null ? "—" : formatCurrency(row.price, row.currency ?? "USD")}</strong>
            <small className={row.changePercent === null ? "muted" : row.changePercent >= 0 ? "positive" : "negative"}>
              {row.changePercent === null ? "No quote" : formatPercent(row.changePercent, true)}
            </small>
          </div>
        </Link>
      )) : <div className="dashboard-empty"><Star size={22}/><p>{user ? "Your watchlist is empty — add the stocks you follow." : "Sign in to see the stocks in your list."}</p></div>}
      <Link href={user ? "/watchlists" : "/login"} className="watchlist-more">{user ? "Open watchlists" : "Sign in"} <ArrowRight size={15}/></Link>
    </section>
  </>;
}

export default async function DashboardPage() {
  // Isolated fault injection is disabled on Vercel and outside the explicit E2E process.
  if (isDeterministicE2EProviderEnabled() && (await headers()).get("x-kairo-e2e-dashboard-failure") === "true") throw new Error("Deterministic transient Dashboard RSC failure");
  const now = new Date().getTime();
  const romeHour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Rome" }).format(now));
  const greeting = romeHour >= 5 && romeHour < 12 ? "Good morning" : romeHour >= 12 && romeHour < 18 ? "Good afternoon" : "Good evening";
  const userPromise = getCurrentUser().catch(() => null);
  return <div className="container-shell page-stack dashboard-page"><DashboardAutoRefresh refreshVersion={now}/>
    <header className="dashboard-heading"><div><span className="page-kicker">Friday</span><h1 className="page-title">{greeting}<Suspense fallback={null}><GreetingName userPromise={userPromise}/></Suspense>.</h1></div></header>
    <Suspense fallback={<DashboardFallback/>}><DashboardContent userPromise={userPromise}/></Suspense>
  </div>;
}
