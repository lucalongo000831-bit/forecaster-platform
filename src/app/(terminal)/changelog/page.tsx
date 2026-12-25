import Link from "next/link";

export const metadata = { title: "Changelog · Friday" };

const ENTRIES = [
  {
    date: "23 Dec 2026",
    title: "Checklist completed: contrast, legal gates, plans and prizes",
    items: [
      "Final contrast guard: no pale surface carries pale text anywhere, including dialogs, tooltips, skeletons and chart cards.",
      "Plans show the proposed Premium price (€19.99/month) as not yet on sale; checkout opens only after a written data display licence and counsel-approved terms.",
      "Challenges list proposed prizes (badges, Premium months) as not promised until written prize rules are approved; no entry fee or cash prize today.",
      "Legal pages updated: independence, licence gate, subscriptions/challenges and privacy controls. Automated audit now checks every button/link for dead controls.",
    ],
  },
  {
    date: "22 Dec 2026",
    title: "Futuristic dark-blue interface",
    items: [
      "Glass colour themes: ten colours (blue, dark ruby, dark emerald, violet, gold, black, silver, petrol, dark rose, dark orange) switchable anytime from the header palette or Settings → Appearance, applied instantly, saved in this browser, with readable text on every theme.",
      "Screeners: original Friday score 0–100 (day-momentum percentile 50%, liquidity percentile 30%, day-range position 20%; missing inputs re-weighted, never invented) with score filter/sort in the URL, 15-row pagination and a locally saved screen configuration.",
      "QA sweep: every main page answers locally; /politicians now redirects to Political intelligence instead of 404, and remaining dark amber/green/red text on blue is readable.",
      "Market calendar now opens on today (Europe/Rome) instead of the 1st of the month, with a Today button, a Today marker on the current day and labelled month/filter/day controls.",
      "Quote provenance: instrument header shows provider, as-of with timezone and market state, and negative changes are red (never green). Portfolio totals are labelled partial or Unavailable instead of $0 when quotes are missing. Trade Republic CSV import now previews rows and asks confirmation before importing.",
      "Independence pass: the AI analyst now presents itself as Friday (not the old name), and the legal Providers page states Friday is an independent product with its own name, logo, interface, copy and calculations, unaffiliated with data providers, exchanges, brokers or other terminals.",
      "Macro data honesty: GDP and inflation levels from providers are now converted to real YoY growth (a raw level can no longer appear as a thousands-of-percent value), and implausible values show as Unavailable instead.",
      "Price consistency: chart and analytics caches now refresh within minutes instead of serving hours-old candles, and quote lists fill any missing symbols from the next provider (each quote keeps its own source and timestamp) instead of silently dropping rows.",
      "Screeners: day-move filter (gainers, losers, ±2% moves, kept in the URL), a breadth strip computed from the delayed quotes shown (up/down count, median, best and worst), and company logos in the rows — no invented scores.",
      "Plans now declare feature availability, server-side gating and opt-in consent; Challenges add original learning achievements; Rankings paginate with provider freshness; Sector Map links modules; momentum/news contrast and method labels fixed; AI & MCP page explains the coming permission-first connector.",
      "Search is now a module router: keyboard navigation, Escape/clear, explicit empty states, direct Overview/Seasonality/Technical/Fundamentals/Signal shortcuts and freshness labels; Discover and Screeners keep filters in the URL, and 404 pages offer search recovery.",
      "Screeners universe widened from 9 to 40 instruments (US mega-caps, semiconductors, ETFs, indices, crypto and Milan names), with venue, day change, change sorting, a Clear filters button and an explicit Delayed timestamp instead of implying live prices.",
      "Button-by-button QA: Settings Profile/Appearance tabs now switch, display switches persist, Political trades paginate for real, the DPO range selector actually reslices the chart, View event brief opens the Newsroom, and dead selectors (Quarterly, Wyckoff/Speed, Completeness/Quality, overview metrics) were removed instead of pretending to work.",
      "Screeners: search, type filter and price sorting; the cards now lead to the instrument table instead of opening the first instrument.",
      "Last visible Kairo mentions renamed to Friday, and pale green/rose/amber surfaces are dark glass with readable text.",
      "Technical now has its own menu entry and /technical address (opens the chart workspace on SPY).",
      "Remaining white/pale panels (pattern, seasonality, transcripts, dialogs) are dark glass with readable text.",
      "Entry screens: slightly blurred global-index board behind the glass access card.",
      "Renamed to Friday across the site, keeping the approved glass logo.",
      "Company logos in dashboard, watchlist and portfolio lists (owner-supplied artwork, initials fallback).",
      "Technical chart light/dark toggle (dark by default, grid stays off in both).",
      "World market globe on Global markets: original dotted-sphere globe, drag to rotate, live open/closed state per exchange.",
      "Challenges (/challenges): daily, weekly and monthly paper-trading leaderboards, prizes to be defined.",
      "Plans (/plans): Free/Premium structure ready for launch, no card requested yet.",
      "Portfolio: import the official Trade Republic transaction CSV — openings, increases and exits update positions, duplicates are skipped automatically, no Trade Republic number/PIN is ever requested or stored.",
      "Technical: provider card and chart tooltip are dark glass too — no white surfaces left.",
      "Clean shell: the big left sidebar is gone — slim top bar with the Friday logo, search and a grid menu holding every section.",
      "Dashboard now shows only your portfolio performance chart and the stocks in your watchlist.",
      "Technical side panels, range selector and feature bars are dark glass with readable text (no more white panels).",
      "Renamed to Friday: Apple-style Glass interface, cinematic deep blue, every unreadable white surface/text pairing fixed.",
      "Technical chart now dark with no grid-square background.",
      "Entire interface restyled: deep navy, cyan accents, glass cards.",
      "Technical rebuilt with its own workspace: vertical drawing rail on the left, flat compact top toolbar (chart type, timeframe, range, layout), slim feature strips, flat study panel on the right, refined site colouring and chart palette (teal/red candles on deep blue).",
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
        <span className="page-kicker">Friday</span>
        <h1 className="page-title">Changelog</h1>
        <p className="muted mt-3">What changed, newest first. Friday improves continuously — check back often.</p>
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

