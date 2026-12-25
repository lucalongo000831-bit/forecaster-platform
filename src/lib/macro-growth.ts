export type MacroPoint = { value: number | null; unit?: string | null };

/**
 * Turn provider macro observations (newest first) into a YoY growth percent.
 * Some providers return a level (real GDP in billions, CPI index), others a
 * ready percent. A level must never be displayed as a percent: compute the
 * change over `lag` periods instead, and reject implausible results rather
 * than showing absurd values (e.g. GDP level 6202 shown as "6202% YoY").
 */
export function macroGrowthPercent(points: MacroPoint[], lag: number, maxAbsPercent = 50): number | null {
  const rows = points.filter((p): p is { value: number; unit?: string | null } => p.value !== null && Number.isFinite(p.value));
  if (!rows.length) return null;
  const latest = rows[0]!;
  const unitIsPercent = /%|percent/i.test(latest.unit ?? "");
  if (unitIsPercent && Math.abs(latest.value) <= maxAbsPercent) return latest.value;
  const prior = rows[lag];
  if (prior && prior.value !== 0) {
    const growth = (latest.value / prior.value - 1) * 100;
    if (Number.isFinite(growth) && Math.abs(growth) <= maxAbsPercent) return growth;
    return null;
  }
  // No prior period to derive growth from: only trust small values that
  // already look like a percent, never a raw level.
  return Math.abs(latest.value) <= maxAbsPercent && unitIsPercent ? latest.value : null;
}
