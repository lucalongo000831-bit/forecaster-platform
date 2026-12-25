export const kairoChartTheme = {
  background: "#070f22",
  surface: "#0a1428",
  grid: "#15264a",
  textPrimary: "#e6eefc",
  textSecondary: "#7e93b8",
  axis: "#243a68",
  crosshair: "#5b7bb4",
  bullish: "#089981",
  bearish: "#f23645",
  primary: "#4f8cff",
  secondary: "#7c8cff",
  comparison: "#2dd4ee",
  benchmark: "#089981",
  averageLong: "#089981",
  averageShort: "#f23645",
  bestMatch: "#818cf8",
  selectedEvent: "#f5c66b",
  volume: "rgba(79, 140, 255, 0.30)",
  referenceLine: "#7c8cff",
} as const;

export const fridayChartThemeLight = {
  ...kairoChartTheme,
  background: "#f4f8ff",
  surface: "#ffffff",
  grid: "#d7e3f5",
  textPrimary: "#0b1e3f",
  textSecondary: "#42597d",
  axis: "#b9cbe6",
  crosshair: "#7c97c4",
} as const;

export type ChartThemeMode = "dark" | "light";
export function chartThemeFor(mode: ChartThemeMode) {
  return mode === "light" ? fridayChartThemeLight : kairoChartTheme;
}

export const kairoRechartsTheme = {
  axis: { fontSize: 11, fill: kairoChartTheme.textSecondary },
  grid: kairoChartTheme.grid,
  cursor: "rgba(79, 140, 255, 0.08)",
  tooltip: {
    backgroundColor: "rgba(10,19,39,.97)",
    border: `1px solid ${kairoChartTheme.grid}`,
    borderRadius: 14,
    boxShadow: "0 16px 40px rgba(0,0,10,.45)",
    color: kairoChartTheme.textPrimary,
    fontSize: 12,
  },
} as const;

export function chartCssVariables() {
  return {
    "--chart-background": kairoChartTheme.background,
    "--chart-grid": kairoChartTheme.grid,
    "--chart-text-primary": kairoChartTheme.textPrimary,
    "--chart-text-secondary": kairoChartTheme.textSecondary,
    "--chart-axis": kairoChartTheme.axis,
    "--chart-crosshair": kairoChartTheme.crosshair,
    "--chart-bullish": kairoChartTheme.bullish,
    "--chart-bearish": kairoChartTheme.bearish,
    "--chart-primary": kairoChartTheme.primary,
    "--chart-comparison": kairoChartTheme.comparison,
    "--chart-volume": kairoChartTheme.volume,
  } as CSSProperties;
}
import type { CSSProperties } from "react";
