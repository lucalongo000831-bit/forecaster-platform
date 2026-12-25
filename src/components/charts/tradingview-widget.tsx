/** Free legal price display: TradingView widget with its branding intact.
 * Display only — Friday never extracts or calculates from widget data. */
export function TradingViewWidget({ symbol, height = 420 }: { symbol: string; height?: number }) {
  const safe = symbol.replace(/[^A-Za-z0-9.:_-]/g, "").slice(0, 32);
  const src = `https://www.tradingview.com/widgetembed/?symbol=${encodeURIComponent(safe)}&interval=D&theme=dark&style=1&locale=en&hide_top_toolbar=0&allow_symbol_change=0`;
  return <iframe title={`TradingView chart ${safe}`} src={src} height={height} style={{ width: "100%", border: 0 }} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />;
}
