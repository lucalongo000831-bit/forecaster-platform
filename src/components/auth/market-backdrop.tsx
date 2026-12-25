const INDICES = [
  "S&P 500", "NASDAQ 100", "DOW JONES", "RUSSELL 2000", "FTSE MIB", "DAX",
  "CAC 40", "FTSE 100", "EURO STOXX 50", "NIKKEI 225", "HANG SENG", "ASX 200",
  "SENSEX", "KOSPI", "IBOVESPA", "TSX", "SMI", "IBEX 35",
] as const;

/** Decorative, original backdrop: blurred global-index board behind the
 *  access card (Luca, 22 Dec). No prices — nothing here claims live data. */
export function MarketBackdrop() {
  return (
    <div className="market-backdrop" aria-hidden="true">
      <div className="market-backdrop-board">
        {INDICES.map((name, i) => (
          <div className="market-backdrop-tile" key={name}>
            <span>{name}</span>
            <svg viewBox="0 0 120 36" preserveAspectRatio="none">
              <polyline
                points={Array.from({ length: 9 }, (_, j) =>
                  `${j * 15},${26 - ((i * 7 + j * j * 3 + j * 5) % 20)}`).join(" ")}
              />
            </svg>
          </div>
        ))}
      </div>
      <div className="market-backdrop-veil" />
    </div>
  );
}
