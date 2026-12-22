import Link from "next/link";

export const metadata = { title: "Changelog · Optimus" };

const ENTRIES = [
  {
    date: "22 Dec 2026",
    title: "Futuristic dark-blue interface",
    items: [
      "Portfolio: import the official Trade Republic transaction CSV — openings, increases and exits update positions, duplicates are skipped automatically, no Trade Republic number/PIN is ever requested or stored.",
      "Technical: provider card and chart tooltip are dark glass too — no white surfaces left.",
      "Clean shell: the big left sidebar is gone — slim top bar with the Optimus logo, search and a grid menu holding every section.",
      "Dashboard now shows only your portfolio performance chart and the stocks in your watchlist.",
      "Technical side panels, range selector and feature bars are dark glass with readable text (no more white panels).",
      "Renamed to Optimus: Apple-style Glass interface, cinematic deep blue, every unreadable white surface/text pairing fixed.",
      "New Optimus logo — glass O cut by an ascending market line — across the sidebar, access gate, sign-in, footer, legal pages and favicon.",
      "Technical chart now dark with no grid-square background.",
      "Entire interface restyled: deep navy, cyan accents, glass cards.",
      "Technical rebuilt TradingView-style: vertical drawing rail on the left, flat compact top toolbar (chart type, timeframe, range, layout), slim feature strips, flat study panel on the right, refined site colouring and chart palette (teal/red candles on deep blue).",
      "New drawing tools: Ray, Parallel channel and Pitchfork, alongside levels, trend, rectangle, Fibonacci, text and anchored VWAP.",
      "Technical workspace: All-in-one button enables four-chart layout, linked crosshair/symbol/timeframe, every feature and every indicator at once.",
      "Dashboard greeting now follows the Europe/Rome clock.",
      "Top Movers added to the left rail; remaining light surfaces (Global Risk card, command palette) brought into the dark theme.",
      "Seasonal Favourites page (/seasonal-favourites): current-month tendency over 20 years for 16 liquid names.",
      "52-Week Highs & Lows page (/highs-lows) and Trend & RSI page (/trend) with SMA50/200 distance, cross state and RSI(14).",
        "Relative Strength vs SPY (/relative-strength), Volatility & ATR (/volatility), Volume Spikes & Gaps (/volume-spikes) and Beta & Correlation vs SPY (/beta-correlation) and Pivot Levels (/pivots) and MACD Momentum (/macd) and Drawdowns & Recovery (/drawdowns) and Bollinger Squeeze (/bollinger) and Fibonacci Retracements (/fibonacci) and Stochastic Oscillator (/stochastic) and ADX Trend Strength (/adx) and Money Flow CMF (/money-flow) and Ichimoku Cloud (/ichimoku) pages.",
    ],
  },
  {
    date: "21 Dec 2026",
    title: "Terminal grid and new sections",
    items: [
      "Terminal-style launcher grid with Seasonal Favourites, Watchlists, Calendar, Upcoming, COT, Rankings, Breakeven, Screeners, US Gov, Insider and Sector Map.",
      "Screeners page with seasonality, momentum and combo cards.",
      "Upcoming earnings and dividends calendar (/upcoming).",
      "Rankings and breakeven pages (/rankings, /breakeven).",
      "COT reports from CFTC data, sector map and insider tracker (/cot, /sector-map, /insider).",
      "Top Movers page (/movers): gainers, losers, most active and market breadth across 50 US names.",
    ],
  },
] as const;

export default function ChangelogPage() {
  return (
    <div className="container-shell page-stack">
      <header>
        <span className="page-kicker">Optimus</span>
        <h1 className="page-title">Changelog</h1>
        <p className="muted mt-3">What changed, newest first. Optimus improves continuously — check back often.</p>
      </header>
      {ENTRIES.map((entry) => (
        <section key={entry.date} className="card p-5">
          <span className="page-kicker">{entry.date}</span>
          <h2 className="mt-1 text-xl font-bold">{entry.title}</h2>
          <ul className="mt-3 grid gap-2">
            {entry.items.map((item) => (
              <li key={item} className="muted">· {item}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className="muted">
        Explore the newest sections: <Link href="/movers">Top Movers</Link> · <Link href="/screeners">Screeners</Link> ·{" "}
        <Link href="/upcoming">Upcoming</Link> · <Link href="/cot">COT</Link>
      </p>
    </div>
  );
}

