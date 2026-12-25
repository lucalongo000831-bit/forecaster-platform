/**
 * Friday Screener Score (original, documented methodology).
 * 0–100, computed only from delayed quote fields already shown:
 *  - Day momentum percentile within the quoted universe: 50%
 *  - Liquidity percentile (log volume, fallback log market cap): 30%
 *  - Position of last price inside the day range: 20%
 * Missing inputs are re-weighted, never invented. A row with no usable
 * input scores null. This is a sorting aid, not investment advice.
 */
export interface ScreenerScoreInput {
  symbol: string;
  price: number;
  changePercent?: number;
  volume?: number | null;
  marketCap?: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
}

export interface ScreenerScore {
  score: number | null;
  momentum: number | null;
  liquidity: number | null;
  rangePosition: number | null;
}

function percentile(values: number[], value: number): number {
  if (values.length <= 1) return 50;
  const below = values.filter((item) => item < value).length;
  const equal = values.filter((item) => item === value).length;
  return ((below + equal / 2) / values.length) * 100;
}

export function screenerScores(rows: ScreenerScoreInput[]): Map<string, ScreenerScore> {
  const changes = rows
    .map((row) => row.changePercent)
    .filter((value): value is number => value !== undefined && Number.isFinite(value));
  const liquidityOf = (row: ScreenerScoreInput) => {
    const raw = row.volume && row.volume > 0 ? row.volume : row.marketCap && row.marketCap > 0 ? row.marketCap : null;
    return raw === null ? null : Math.log10(raw);
  };
  const liquidities = rows
    .map(liquidityOf)
    .filter((value): value is number => value !== null && Number.isFinite(value));

  return new Map(
    rows.map((row) => {
      const momentum =
        row.changePercent !== undefined && Number.isFinite(row.changePercent)
          ? percentile(changes, row.changePercent)
          : null;
      const liquidityRaw = liquidityOf(row);
      const liquidity = liquidityRaw === null ? null : percentile(liquidities, liquidityRaw);
      const rangePosition =
        row.dayHigh != null && row.dayLow != null && row.dayHigh > row.dayLow && row.price > 0
          ? Math.min(100, Math.max(0, ((row.price - row.dayLow) / (row.dayHigh - row.dayLow)) * 100))
          : null;
      const parts: [number | null, number][] = [
        [momentum, 0.5],
        [liquidity, 0.3],
        [rangePosition, 0.2],
      ];
      const usable = parts.filter(([value]) => value !== null) as [number, number][];
      const weight = usable.reduce((sum, [, w]) => sum + w, 0);
      const score = weight
        ? Math.round(usable.reduce((sum, [value, w]) => sum + value * w, 0) / weight)
        : null;
      return [row.symbol, { score, momentum, liquidity, rangePosition }];
    }),
  );
}

export const SCORE_FILTERS = [
  { value: "all", label: "All scores" },
  { value: "70", label: "Score 70+" },
  { value: "50", label: "Score 50+" },
  { value: "30", label: "Score under 30" },
] as const;

export type ScoreFilter = (typeof SCORE_FILTERS)[number]["value"];

export function parseScoreFilter(value: string | undefined): ScoreFilter {
  return SCORE_FILTERS.some((filter) => filter.value === value) ? (value as ScoreFilter) : "all";
}

export function matchesScore(score: number | null, filter: ScoreFilter): boolean {
  if (filter === "all") return true;
  if (score === null) return false;
  if (filter === "30") return score < 30;
  return score >= Number(filter);
}
