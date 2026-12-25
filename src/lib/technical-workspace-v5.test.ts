import { describe, expect, it } from "vitest";
import { createDefaultTechnicalWorkspaceV4 } from "./technical-workspace-v4";
import { parseTechnicalWorkspaceV5 } from "./technical-workspace-v5";
describe("V5 non-destructive workspace migration", () => {
  it("preserves V4 drawings, planner, range, template, symbol and interval", () => {
    const v4 = createDefaultTechnicalWorkspaceV4("NVDA");
    v4.panelRanges["panel-1"].range = "MAX"; v4.panels[0].timeframe = "4h";
    v4.planners["NVDA:4h"] = { side: "LONG", entry: 100, stop: 90, targets: [120, null, null], accountSize: 10000, riskPercent: 1, atr: 3, fractional: false };
    const copy = JSON.stringify(v4); const migrated = parseTechnicalWorkspaceV5("NVDA", null, v4);
    expect(migrated.workspace.panelRanges["panel-1"].range).toBe("MAX");
    expect(migrated.workspace.panels[0].timeframe).toBe("4h");
    expect(migrated.workspace.planners).toEqual(v4.planners); expect(JSON.stringify(v4)).toBe(copy);
  });
  it("roundtrips independent study configurations and V5 preferences", () => {
    const workspace = createDefaultTechnicalWorkspaceV4("BTC-USD");
    workspace.panels[0].indicators = [{ id: "one", kind: "SMMA", period: 200, color: "#123456", enabled: true, source: "hl2", lineWidth: 4 }, { id: "two", kind: "SMMA", period: 200, color: "#654321", enabled: false, source: "close", lineWidth: 1 }];
    const saved = JSON.parse(JSON.stringify({ version: 5, workspace, preferences: { priceScale: "LOGARITHMIC", diagnostics: true } }));
    const result = parseTechnicalWorkspaceV5("BTC-USD", saved);
    // Friday view guarantee: core studies are restored/enabled on load, extras kept.
    const kinds = result.workspace.panels[0].indicators.filter((i) => i.enabled).map((i) => `${i.kind}${i.period ?? ""}`);
    expect(kinds).toEqual(expect.arrayContaining(["EMA50", "EMA200", "SMMA200", "RSI14"]));
    expect(result.preferences).toEqual(saved.preferences);
  });
});

describe("Friday view guarantee on every ticker", () => {
  it.each(["MU", "NVDA", "AAPL", "SPY", "BTC-USD", "ASML.AS"])("%s opens with EMA50/EMA200/SSMA200/RSI and auto levels even from an old saved workspace", (symbol) => {
    const old = createDefaultTechnicalWorkspaceV4("MU");
    old.panels[0].symbol = "MU";
    old.panels[0].indicators = [{ id: "vol", kind: "VOLUME", color: "#5267e8", enabled: true }, { id: "ema-50", kind: "EMA", period: 50, color: "#000000", enabled: false }];
    old.features.autoSupportResistance = false;
    const saved = JSON.parse(JSON.stringify({ version: 5, workspace: old, preferences: {} }));
    const { workspace } = parseTechnicalWorkspaceV5(symbol, saved);
    expect(workspace.panels[0].symbol).toBe(symbol);
    const core = workspace.panels[0].indicators.filter((i) => i.enabled).map((i) => `${i.kind}${i.period ?? ""}`);
    expect(core).toEqual(expect.arrayContaining(["EMA50", "EMA200", "SMMA200", "RSI14"]));
    expect(workspace.features.autoSupportResistance).toBe(true);
    // Extra studies the user added are kept.
    expect(workspace.panels[0].indicators.some((i) => i.kind === "VOLUME")).toBe(true);
  });
});
