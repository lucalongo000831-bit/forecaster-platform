/**
 * Day-move filter and breadth for the Screeners universe.
 * Computed only from the delayed day change already shown in the table:
 * no invented scores, signals or live claims.
 */
export type MoveFilter = "all" | "gainers" | "losers" | "big-up" | "big-down";

export const MOVE_FILTERS: { value: MoveFilter; label: string }[] = [
  { value: "all", label: "All day moves" },
  { value: "gainers", label: "Gainers only" },
  { value: "losers", label: "Losers only" },
  { value: "big-up", label: "Up 2% or more" },
  { value: "big-down", label: "Down 2% or more" },
];

export function parseMoveFilter(value: string | undefined): MoveFilter {
  return MOVE_FILTERS.some((filter) => filter.value === value)
    ? (value as MoveFilter)
    : "all";
}

export function matchesMove(changePercent: number | undefined, move: MoveFilter): boolean {
  if (move === "all") return true;
  if (changePercent === undefined || !Number.isFinite(changePercent)) return false;
  switch (move) {
    case "gainers":
      return changePercent > 0;
    case "losers":
      return changePercent < 0;
    case "big-up":
      return changePercent >= 2;
    case "big-down":
      return changePercent <= -2;
  }
}

export interface MoveBreadth {
  quoted: number;
  gainers: number;
  losers: number;
  flat: number;
  medianChange: number | null;
  best: { symbol: string; changePercent: number } | null;
  worst: { symbol: string; changePercent: number } | null;
}

export function moveBreadth(
  rows: { symbol: string; changePercent?: number }[],
): MoveBreadth {
  const quoted = rows.filter(
    (row): row is { symbol: string; changePercent: number } =>
      row.changePercent !== undefined && Number.isFinite(row.changePercent),
  );
  const changes = quoted.map((row) => row.changePercent).sort((a, b) => a - b);
  const medianChange = changes.length
    ? changes.length % 2
      ? changes[(changes.length - 1) / 2]
      : (changes[changes.length / 2 - 1] + changes[changes.length / 2]) / 2
    : null;
  const best = quoted.length
    ? quoted.reduce((top, row) => (row.changePercent > top.changePercent ? row : top))
    : null;
  const worst = quoted.length
    ? quoted.reduce((low, row) => (row.changePercent < low.changePercent ? row : low))
    : null;
  return {
    quoted: quoted.length,
    gainers: quoted.filter((row) => row.changePercent > 0).length,
    losers: quoted.filter((row) => row.changePercent < 0).length,
    flat: quoted.filter((row) => row.changePercent === 0).length,
    medianChange,
    best,
    worst,
  };
}
