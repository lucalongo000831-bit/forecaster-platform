import type { TechnicalIndicatorConfig, TechnicalWorkspaceV4 } from "@/types";
import { parseTechnicalWorkspaceV4 } from "./technical-workspace-v4";
import { DEFAULT_TECHNICAL_INDICATORS } from "./technical-workspace-v2";

/**
 * Friday view guarantee: every ticker's Technical page opens with the same
 * chart setup (EMA 50, EMA 200, SSMA 200, RSI 14, auto key levels), whatever
 * older per-symbol workspace was saved in the browser. Extra studies the user
 * added are kept; core studies are re-enabled and missing ones restored.
 * The active panel always shows the symbol from the route.
 */
export function ensureFridayTechnicalView(workspace: TechnicalWorkspaceV4, symbol: string): TechnicalWorkspaceV4 {
  const routeSymbol = symbol.toUpperCase();
  const core = DEFAULT_TECHNICAL_INDICATORS.filter((item) => item.enabled);
  const panels = workspace.panels.map((panel) => {
    const extras = panel.indicators.filter((item) => !core.some((c) => c.kind === item.kind && c.period === item.period));
    const indicators: TechnicalIndicatorConfig[] = [
      ...core.map((c) => ({ ...c, ...(panel.indicators.find((item) => item.kind === c.kind && item.period === c.period) ?? {}), id: c.id, kind: c.kind, period: c.period, color: c.color, enabled: true })),
      ...extras,
    ].slice(0, 12);
    return { ...panel, symbol: panel.id === workspace.activePanelId ? routeSymbol : panel.symbol, indicators };
  });
  return { ...workspace, panels, features: { ...workspace.features, autoSupportResistance: true } };
}
export type V5PriceScale = "LINEAR" | "LOGARITHMIC" | "PERCENTAGE";
export interface V5Preferences { priceScale: V5PriceScale; diagnostics: boolean; }
export const DEFAULT_V5_PREFERENCES: V5Preferences = { priceScale: "LINEAR", diagnostics: false };
export function technicalV5StorageKey(symbol: string) { return `kairo:technical:v5:${symbol.toUpperCase()}`; }
export function parseTechnicalWorkspaceV5(symbol: string, value: unknown, v4?: unknown, v3?: unknown, v2?: unknown, v1?: unknown): { workspace: TechnicalWorkspaceV4; preferences: V5Preferences } {
  const saved = value && typeof value === "object" ? value as { version?: number; workspace?: unknown; preferences?: Partial<V5Preferences> } : null;
  const valid = saved?.version === 5;
  const workspace = ensureFridayTechnicalView(parseTechnicalWorkspaceV4(symbol, valid ? saved.workspace : v4, v3, v2, v1), symbol);
  return { workspace, preferences: { priceScale: valid && ["LINEAR", "LOGARITHMIC", "PERCENTAGE"].includes(saved.preferences?.priceScale ?? "") ? saved.preferences!.priceScale! : "LINEAR", diagnostics: valid && saved.preferences?.diagnostics === true } };
}
