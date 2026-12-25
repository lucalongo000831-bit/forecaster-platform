"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Anchor, AreaChart, ArrowRight, BarChart3, CandlestickChart, ChevronDown, Columns3, Eraser, Expand, GitFork, Grid2X2, LineChart, Maximize2, Minimize2, Minus, MousePointer2, MoveDiagonal, Percent, Plus, RotateCcw, Rows3, Ruler, Save, Slash, Square, Trash2, TrendingUp, Type } from "lucide-react";
import type { MtfTechnicalLevel, PositionPlannerInput, RangedVolumeProfileResult, TechnicalChartResponse, TechnicalDrawing, TechnicalDrawingTool, TechnicalHistoricalRange, TechnicalLayout, TechnicalPanelRangeState, TechnicalPanelState, TechnicalRangeSelection, TechnicalTemplateV4, TechnicalTimeframe, TechnicalWorkspaceV4 } from "@/types";
import { TECHNICAL_ALERT_CONDITIONS, TECHNICAL_ALERT_REGISTRY, TECHNICAL_DRAWING_REGISTRY, TECHNICAL_TIMEFRAMES, calculateAnchoredVolumeProfile, calculateCrossAssetContext, calculateFixedRangeVolumeProfile, calculateMarketStructure, calculateMtfStructure, calculateMtfTechnicalLevels, calculatePositionPlan, calculateSessionAnalytics, calculateTechnicalConfluenceV2, calculateTechnicalConfluenceV4, calculateTechnicalDivergences, calculateTechnicalLevels, calculateTechnicalStructureV4, calculateVolumeProfile, calculateIndicatorSeries, defaultTechnicalBenchmark, type TechnicalAlertConditionId } from "@/engines/technical";
import { TechnicalTerminalChart } from "@/components/charts/technical/technical-terminal-chart";
import { requestTechnicalHistory, retainTechnicalDatasets, technicalRequestKey } from "@/lib/technical-history-client";
import { movingAverageOnVisibleHistory } from "@/engines/technical/studies-v5";
import { IndicatorManagerV5 } from "./indicator-manager-v5";
import { TechnicalProfileDateSelect } from "./technical-profile-date-select";
import { DEFAULT_V5_PREFERENCES, parseTechnicalWorkspaceV5, technicalV5StorageKey, type V5Preferences } from "@/lib/technical-workspace-v5";
import { MAX_CUSTOM_TECHNICAL_TEMPLATES, sanitizeTechnicalNote, technicalDrawingKey, technicalV1StorageKey, technicalV2StorageKey } from "@/lib/technical-workspace-v2";
import { MAX_TECHNICAL_PROFILES_PER_DATASET, technicalV3StorageKey } from "@/lib/technical-workspace-v3";
import { applyTechnicalTemplateV4, BUILT_IN_TECHNICAL_TEMPLATES_V4, createDefaultTechnicalWorkspaceV4, DEFAULT_POSITION_PLANNER, TECHNICAL_HISTORICAL_RANGES, technicalV4StorageKey } from "@/lib/technical-workspace-v4";

const DRAWING_ICONS: Record<string, typeof Minus> = {
  horizontal: Minus, trend: TrendingUp, "horizontal-ray": ArrowRight, vertical: Columns3,
  rectangle: Square, "fib-retracement": Percent, "fib-extension": MoveDiagonal, text: Type,
  "anchored-vwap": Anchor, ray: Slash, "parallel-channel": Rows3, pitchfork: GitFork,
};
const EMPTY_MTF_LEVELS: MtfTechnicalLevel[] = [];
const EMPTY_RANGED_PROFILES: Array<RangedVolumeProfileResult & { id: string }> = [];
function panelCount(layout: TechnicalLayout) { return layout === "single" ? 1 : layout === "four-grid" ? 4 : 2; }
function datasetKey(symbol: string, timeframe: TechnicalTimeframe) { return `${symbol.toUpperCase()}:${timeframe}`; }
const datasetRequestKey = technicalRequestKey;
function lastVerifiedDataset(datasets: Record<string, TechnicalChartResponse>, symbol: string, timeframe: TechnicalTimeframe) {
  return Object.values(datasets).reverse().find((response) => response.data.symbol === symbol.toUpperCase() && response.data.timeframe === timeframe) ?? null;
}
function defaultRangeSelection(timeframe: TechnicalTimeframe): TechnicalRangeSelection { return { range: timeframe === "1m" ? "1D" : ["5m", "15m"].includes(timeframe) ? "5D" : ["30m", "1h", "4h"].includes(timeframe) ? "1M" : "1Y", from: null, to: null }; }
function defaultPanelRange(timeframe: TechnicalTimeframe): TechnicalPanelRangeState { return { ...defaultRangeSelection(timeframe), availability: "LOADING", reason: null }; }
function exchangeTimeZone(exchange: string) { const value = exchange.toUpperCase(); return value.includes("MIL") || value.includes("MTA") ? "Europe/Rome" : value.includes("LSE") || value.includes("LONDON") ? "Europe/London" : value.includes("TOK") ? "Asia/Tokyo" : "America/New_York"; }

function clonePanel(panel: TechnicalPanelState, id: string, timeframe = panel.timeframe): TechnicalPanelState {
  return { ...panel, id, timeframe, indicators: panel.indicators.map((indicator) => ({ ...indicator })), comparisons: [...panel.comparisons] };
}

function drawingLabel(drawing: TechnicalDrawing, index: number) {
  if (drawing.type === "horizontal") return `Level ${drawing.points[0].price.toFixed(2)}`;
  if (drawing.type === "text") return drawing.text ?? `Note ${index + 1}`;
  return `${TECHNICAL_DRAWING_REGISTRY.find((definition) => definition.id === drawing.type)?.label ?? drawing.type} ${index + 1}`;
}

export function TechnicalChartWorkspace({ symbol }: { symbol: string }) {
  const normalized = symbol.toUpperCase();
  const shellRef = useRef<HTMLDivElement>(null);
  const resetViewRefs = useRef<Record<string, () => void>>({});
  const [workspace, setWorkspace] = useState<TechnicalWorkspaceV4>(() => createDefaultTechnicalWorkspaceV4(normalized));
  const [datasets, setDatasets] = useState<Record<string, TechnicalChartResponse>>({});
  const [verifiedPanels, setVerifiedPanels] = useState<Record<string, TechnicalChartResponse>>({});
  const [v5Preferences, setV5Preferences] = useState<V5Preferences>(DEFAULT_V5_PREFERENCES);
  const [goToDate, setGoToDate] = useState("");
  const navigationRefs = useRef<Record<string, (action: "LATEST" | "DATE" | "FIT_VISIBLE", date?: string) => boolean>>({});
  const [navigationMessage, setNavigationMessage] = useState("");
  const generation = useRef(0);
  const loadController = useRef<AbortController | null>(null);
  const [loadingKeys, setLoadingKeys] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [drawingTool, setDrawingTool] = useState<TechnicalDrawingTool>("cursor");
  const [drawingText, setDrawingText] = useState("Research note");
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [linkedCrosshair, setLinkedCrosshair] = useState<{ sourcePanelId: string; timestamp: string | null } | null>(null);
  const [maximizedPanelId, setMaximizedPanelId] = useState<string | null>(null);
  const [compareInput, setCompareInput] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateMessage, setTemplateMessage] = useState("");
  const [fullscreenError, setFullscreenError] = useState("");
  const [resetArmed, setResetArmed] = useState(false);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [alertCondition, setAlertCondition] = useState<TechnicalAlertConditionId>("TECH_PRICE_CROSS_LEVEL");
  const [alertValue, setAlertValue] = useState(70);
  const [alertMessage, setAlertMessage] = useState("");
  const [alertBusy, setAlertBusy] = useState(false);
  const [profileStart, setProfileStart] = useState("");
  const [profileEnd, setProfileEnd] = useState("");
  const [profileBins, setProfileBins] = useState(24);
  const [profileValueArea, setProfileValueArea] = useState(70);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const chartThemeMode = useSyncExternalStore<"dark" | "light">(
    (notify) => { window.addEventListener("storage", notify); return () => window.removeEventListener("storage", notify); },
    () => { try { return window.localStorage.getItem("friday-technical-theme") === "light" ? "light" : "dark"; } catch { return "dark"; } },
    () => "dark",
  );
  const toggleChartTheme = () => { const next = chartThemeMode === "dark" ? "light" : "dark"; try { window.localStorage.setItem("friday-technical-theme", next); } catch {} window.dispatchEvent(new StorageEvent("storage", { key: "friday-technical-theme" })); };
  const handleCrosshairTime = useCallback((sourcePanelId: string, timestamp: string | null) => {
    if (!workspace.links.crosshair) return;
    setLinkedCrosshair((current) => current?.sourcePanelId === sourcePanelId && current.timestamp === timestamp ? current : { sourcePanelId, timestamp });
  }, [workspace.links.crosshair]);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const v4Raw = localStorage.getItem(technicalV4StorageKey(normalized));
        const v3Raw = localStorage.getItem(technicalV3StorageKey(normalized));
        const v2Raw = localStorage.getItem(technicalV2StorageKey(normalized));
        const v1Raw = localStorage.getItem(technicalV1StorageKey(normalized));
        const v5Raw = localStorage.getItem(technicalV5StorageKey(normalized));
        const saved = parseTechnicalWorkspaceV5(normalized, v5Raw ? JSON.parse(v5Raw) : null, v4Raw ? JSON.parse(v4Raw) : null, v3Raw ? JSON.parse(v3Raw) : null, v2Raw ? JSON.parse(v2Raw) : null, v1Raw ? JSON.parse(v1Raw) : null);
        setWorkspace(saved.workspace); setV5Preferences(saved.preferences);
      } catch {
        setWorkspace(createDefaultTechnicalWorkspaceV4(normalized));
      }
      setPreferencesReady(true);
    });
  }, [normalized]);

  useEffect(() => {
    if (!preferencesReady) return;
    try { localStorage.setItem(technicalV5StorageKey(normalized), JSON.stringify({ version: 5, workspace, preferences: v5Preferences })); } catch { /* Storage quota must not crash financial charts. */ }
  }, [normalized, preferencesReady, workspace, v5Preferences]);

  const visiblePanels = useMemo(() => maximizedPanelId ? workspace.panels.filter((panel) => panel.id === maximizedPanelId) : workspace.panels.slice(0, panelCount(workspace.layout)), [maximizedPanelId, workspace.layout, workspace.panels]);
  const activePanel = workspace.panels.find((panel) => panel.id === workspace.activePanelId) ?? workspace.panels[0];
  const activeRange = useMemo(() => workspace.panelRanges[activePanel.id] ?? { range: "1Y" as const, from: null, to: null, availability: "LOADING" as const, reason: null }, [activePanel.id, workspace.panelRanges]);
  const activeDataset = datasets[datasetRequestKey(activePanel.symbol, activePanel.timeframe, activeRange)] ?? (verifiedPanels[activePanel.id]?.data.symbol === activePanel.symbol ? verifiedPanels[activePanel.id] : null);
  const profileDateOptions = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    return activeDataset?.data.bars.map((bar) => ({ value: bar.timestamp, label: formatter.format(new Date(bar.timestamp)) })) ?? [];
  }, [activeDataset?.data.bars]);
  const displayedTimeframe = activeDataset?.data.timeframe ?? activePanel.timeframe;
  const activeDrawingKey = technicalDrawingKey(activePanel.symbol, displayedTimeframe);
  const activeDrawings = workspace.drawings[activeDrawingKey] ?? [];
  const activeProfileDefinitions = useMemo(() => workspace.profiles[activeDrawingKey] ?? [], [activeDrawingKey, workspace.profiles]);
  const activeLevels = useMemo(() => activeDataset ? calculateTechnicalLevels(activeDataset.data.bars) : [], [activeDataset]);
  const activeProfile = useMemo(() => activeDataset ? calculateVolumeProfile(activeDataset.data.bars) : calculateVolumeProfile([]), [activeDataset]);
  const activeStructure = useMemo(() => activeDataset ? calculateMarketStructure(activeDataset.data.bars) : null, [activeDataset]);
  const activeDivergences = useMemo(() => activeDataset ? calculateTechnicalDivergences(activeDataset.data.bars) : null, [activeDataset]);
  const activeAdvancedStructure = useMemo(() => activeDataset && activeStructure ? calculateTechnicalStructureV4(activeDataset.data.bars, activeStructure) : null, [activeDataset, activeStructure]);
  const plannerKey = datasetKey(activePanel.symbol, displayedTimeframe);
  const activePlanner = workspace.planners[plannerKey] ?? DEFAULT_POSITION_PLANNER;
  const positionPlan = useMemo(() => calculatePositionPlan(activePlanner), [activePlanner]);
  const benchmarkSymbol = workspace.benchmarks[activePanel.id] ?? defaultTechnicalBenchmark(activePanel.symbol);
  const benchmarkDataset = datasets[datasetRequestKey(benchmarkSymbol, activePanel.timeframe, activeRange)] ?? lastVerifiedDataset(datasets, benchmarkSymbol, activePanel.timeframe);
  const crossAsset = useMemo(() => activeDataset && benchmarkDataset && activeDataset.data.timeframe === activePanel.timeframe && benchmarkDataset.data.timeframe === activeDataset.data.timeframe && benchmarkDataset.data.requestedRange === activeDataset.data.requestedRange ? calculateCrossAssetContext(activeDataset.data.bars, benchmarkDataset.data.bars, benchmarkSymbol, { timeframe: activeDataset.data.timeframe, assetClass: activePanel.symbol.endsWith("-USD") ? "CRYPTO" : "EQUITY" }) : null, [activeDataset, activePanel.symbol, activePanel.timeframe, benchmarkDataset, benchmarkSymbol]);
  const mtfDatasets = useMemo(() => Object.fromEntries((["15m", "1h", "4h", "1D"] as TechnicalTimeframe[]).flatMap((timeframe) => { const selection = timeframe === activePanel.timeframe ? activeRange : defaultRangeSelection(timeframe); const data = datasets[datasetRequestKey(activePanel.symbol, timeframe, selection)]?.data.bars; return data ? [[timeframe, data]] : []; })), [activePanel.symbol, activePanel.timeframe, activeRange, datasets]);
  const mtfStructure = useMemo(() => calculateMtfStructure(mtfDatasets), [mtfDatasets]);
  const mtfLevels = useMemo(() => calculateMtfTechnicalLevels(mtfDatasets), [mtfDatasets]);
  const sessionAnalytics = useMemo(() => activeDataset ? calculateSessionAnalytics(activeDataset.data.bars, { timeframe: activeDataset.data.timeframe, assetClass: activePanel.symbol.endsWith("-USD") ? "CRYPTO" : "EQUITY", timeZone: exchangeTimeZone(activeDataset.data.exchange) }) : null, [activeDataset, activePanel.symbol]);
  const rangedProfiles = useMemo(() => activeDataset ? activeProfileDefinitions.flatMap<RangedVolumeProfileResult & { id: string }>((definition) => { const profile = definition.kind === "FIXED" ? calculateFixedRangeVolumeProfile(activeDataset.data.bars, definition.startTimestamp, definition.endTimestamp ?? definition.startTimestamp, definition.binCount, definition.valueAreaPercent) : calculateAnchoredVolumeProfile(activeDataset.data.bars, definition.startTimestamp, definition.endTimestamp, definition.binCount, definition.valueAreaPercent); return definition.visible ? [{ ...profile, id: definition.id }] : []; }) : [], [activeDataset, activeProfileDefinitions]);
  const confluence = useMemo(() => activeDataset && activeStructure && activeDivergences ? calculateTechnicalConfluenceV2({ bars: activeDataset.data.bars, structure: activeStructure, mtfStructure, mtfLevels, profile: activeProfile, divergences: activeDivergences }) : null, [activeDataset, activeDivergences, activeProfile, activeStructure, mtfLevels, mtfStructure]);
  const confluenceV4 = useMemo(() => calculateTechnicalConfluenceV4({ structure: activeStructure, advanced: activeAdvancedStructure, divergences: activeDivergences, crossAsset }), [activeAdvancedStructure, activeDivergences, activeStructure, crossAsset]);
  const panelAnalytics = useMemo(() => Object.fromEntries(visiblePanels.flatMap((panel) => {
    const selection = workspace.panelRanges[panel.id] ?? { range: "1Y" as const, from: null, to: null };
    const response = datasets[datasetRequestKey(panel.symbol, panel.timeframe, selection)] ?? (verifiedPanels[panel.id]?.data.symbol === panel.symbol ? verifiedPanels[panel.id] : null);
    if (!response) return [];
    const isActiveDataset = response === activeDataset;
    const structure = isActiveDataset && activeStructure ? activeStructure : calculateMarketStructure(response.data.bars);
    return [[panel.id, {
      levels: workspace.features.autoSupportResistance ? isActiveDataset ? activeLevels : calculateTechnicalLevels(response.data.bars) : [],
      structure: workspace.features.marketStructure ? structure : null,
      divergences: workspace.features.divergences ? isActiveDataset && activeDivergences ? activeDivergences.divergences : calculateTechnicalDivergences(response.data.bars).divergences : [],
      advanced: workspace.features.liquidity || workspace.features.fairValueGaps || workspace.features.displacement ? isActiveDataset && activeAdvancedStructure ? activeAdvancedStructure : calculateTechnicalStructureV4(response.data.bars, structure) : null,
    }]];
  })), [activeAdvancedStructure, activeDataset, activeDivergences, activeLevels, activeStructure, datasets, verifiedPanels, visiblePanels, workspace.features.autoSupportResistance, workspace.features.displacement, workspace.features.divergences, workspace.features.fairValueGaps, workspace.features.liquidity, workspace.features.marketStructure, workspace.panelRanges]);

  const loadKeys = useMemo(() => {
    const requested = visiblePanels.flatMap((panel) => { const selection = workspace.panelRanges[panel.id] ?? { range: "1Y" as const, from: null, to: null }; return [{ symbol: panel.symbol, timeframe: panel.timeframe, selection }, ...panel.comparisons.map((comparison) => ({ symbol: comparison, timeframe: panel.timeframe, selection }))]; });
    if (workspace.features.structureSummary || workspace.features.marketStructure || workspace.features.mtfSupportResistance) (["15m", "1h", "4h", "1D"] as TechnicalTimeframe[]).forEach((timeframe) => {
      if (requested.some((item) => item.symbol === activePanel.symbol && item.timeframe === timeframe)) return;
      requested.push({ symbol: activePanel.symbol, timeframe, selection: defaultPanelRange(timeframe) });
    });
    if (workspace.features.crossAsset) requested.push({ symbol: benchmarkSymbol, timeframe: activePanel.timeframe, selection: activeRange });
    return [...new Map(requested.map((item) => [datasetRequestKey(item.symbol, item.timeframe, item.selection), item])).values()];
  }, [activePanel.symbol, activePanel.timeframe, activeRange, benchmarkSymbol, visiblePanels, workspace.features.crossAsset, workspace.features.marketStructure, workspace.features.mtfSupportResistance, workspace.features.structureSummary, workspace.panelRanges]);

  const loadPlan = JSON.stringify(loadKeys.map((item) => {
    const panels = visiblePanels.filter((panel) => panel.symbol === item.symbol && panel.timeframe === item.timeframe && datasetRequestKey(panel.symbol, panel.timeframe, workspace.panelRanges[panel.id] ?? defaultPanelRange(panel.timeframe)) === datasetRequestKey(item.symbol, item.timeframe, item.selection));
    const warmup = Math.max(500, ...panels.flatMap((panel) => panel.indicators.filter((row) => row.enabled).map((row) => (row.period ?? 26) * 10)));
    // Availability/reason are response diagnostics, not request identity.
    // Including them restarted a failed request when its own error rendered,
    // cancelling the retry and issuing an extra transport.
    return { ...item, selection: { range: item.selection.range, from: item.selection.from, to: item.selection.to }, warmup, panelIds: panels.map((panel) => panel.id) };
  }));
  const load = useCallback(async (force = false) => {
    const id = ++generation.current;
    loadController.current?.abort();
    const controller = new AbortController(); loadController.current = controller;
    const plan = JSON.parse(loadPlan) as Array<{ symbol: string; timeframe: TechnicalTimeframe; selection: TechnicalRangeSelection; warmup: number; panelIds: string[] }>;
    const keys = plan.map((item) => datasetRequestKey(item.symbol, item.timeframe, item.selection));
    setLoadingKeys(keys);
    await Promise.all(plan.map(async (item) => {
      const key = datasetRequestKey(item.symbol, item.timeframe, item.selection);
      try {
        const response = await requestTechnicalHistory(item.symbol, item.timeframe, item.selection, controller.signal, item.warmup, force);
        if (generation.current !== id || controller.signal.aborted) return;
        setDatasets((current) => retainTechnicalDatasets(current, key, response));
        if (item.panelIds.length) setVerifiedPanels((current) => ({ ...current, ...Object.fromEntries(item.panelIds.map((panelId) => [panelId, response])) }));
        setErrors((current) => ({ ...current, [key]: "" }));
        setWorkspace((current) => {
          const panelRanges = { ...current.panelRanges }; let changed = false;
          for (const panel of current.panels) {
            const selection = panelRanges[panel.id] ?? defaultPanelRange(panel.timeframe);
            if (datasetRequestKey(panel.symbol, panel.timeframe, selection) !== key) continue;
            const availability = response.data.rangeAvailability ?? "AVAILABLE"; const reason = response.data.rangeMessage ?? null;
            if (selection.availability !== availability || selection.reason !== reason) { panelRanges[panel.id] = { ...selection, availability, reason }; changed = true; }
          }
          return changed ? { ...current, panelRanges } : current;
        });
      } catch (error) {
        if (generation.current !== id || controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Technical history unavailable.";
        setErrors((current) => ({ ...current, [key]: message }));
        setWorkspace((current) => ({ ...current, panelRanges: { ...current.panelRanges, ...Object.fromEntries(item.panelIds.map((panelId) => [panelId, { ...current.panelRanges[panelId], availability: "UNAVAILABLE" as const, reason: message }])) } }));
      } finally {
        if (generation.current === id) setLoadingKeys((current) => current.filter((value) => value !== key));
      }
    }));
  }, [loadPlan]);

  const cancelLoad = useCallback(() => { generation.current++; loadController.current?.abort(); }, []);
  useEffect(() => {
    let active = true;
    if (preferencesReady) queueMicrotask(() => { if (active) void load(); });
    const timer = setInterval(() => { if (active && preferencesReady && document.visibilityState === "visible") void load(true); }, 60_000);
    return () => { active = false; clearInterval(timer); cancelLoad(); };
  }, [load, preferencesReady, cancelLoad]);

  const updateWorkspacePanel = useCallback((panelId: string, patch: Partial<TechnicalPanelState>) => {
    setWorkspace((current) => {
      if (!current.panels.some((panel) => panel.id === panelId)) return current;
      const panels = current.panels.map((panel) => {
        if (panel.id === panelId) return { ...panel, ...patch };
        const linked: Partial<TechnicalPanelState> = {};
        if (current.links.symbol && patch.symbol) linked.symbol = patch.symbol;
        if (current.links.timeframe && patch.timeframe) linked.timeframe = patch.timeframe;
        return Object.keys(linked).length ? { ...panel, ...linked } : panel;
      });
      const panelRanges = { ...current.panelRanges };
      // Range and interval are independent; unsupported selections remain explicit.
      return { ...current, ...(patch.symbol ? { recentSymbols: [patch.symbol, ...current.recentSymbols.filter((item) => item !== patch.symbol)].slice(0, 8) } : {}), panels, panelRanges };
    });
  }, []);

  const changeLayout = (layout: TechnicalLayout) => setWorkspace((current) => {
    const count = panelCount(layout);
    const source = current.panels.find((panel) => panel.id === current.activePanelId) ?? current.panels[0];
    const presets: TechnicalTimeframe[] = [source.timeframe, "4h", "1h", "15m"];
    const panels = Array.from({ length: count }, (_, index) => current.panels[index] ?? clonePanel(source, `panel-${index + 1}`, presets[index]));
    return { ...current, layout, panels, panelRanges: { ...current.panelRanges, ...Object.fromEntries(panels.map((panel) => [panel.id, current.panelRanges[panel.id] ?? defaultPanelRange(panel.timeframe)])) }, activePanelId: panels.some((panel) => panel.id === current.activePanelId) ? current.activePanelId : panels[0].id };
  });

  const addComparison = () => {
    const next = compareInput.trim().toUpperCase();
    if (!/^(?:\^[A-Z0-9][A-Z0-9.-]{0,29}|[A-Z0-9][A-Z0-9.^=-]{0,30})$/.test(next) || next === activePanel.symbol || activePanel.comparisons.includes(next) || activePanel.comparisons.length >= 3) return;
    updateWorkspacePanel(activePanel.id, { comparisons: [...activePanel.comparisons, next] });
    setCompareInput("");
  };
  const setActiveDrawings = (updater: (current: TechnicalDrawing[]) => TechnicalDrawing[]) => setWorkspace((current) => ({ ...current, drawings: { ...current.drawings, [activeDrawingKey]: updater(current.drawings[activeDrawingKey] ?? []).slice(-100) } }));
  const applyTemplate = (template: TechnicalTemplateV4) => { setWorkspace((current) => applyTechnicalTemplateV4(current, template)); setTemplateMessage(`${template.name} template applied.`); };
  const saveTemplate = () => {
    const name = sanitizeTechnicalNote(templateName).slice(0, 40);
    if (!name) { setTemplateMessage("Enter a template name."); return; }
    if (workspace.customTemplates.length >= MAX_CUSTOM_TECHNICAL_TEMPLATES) { setTemplateMessage("Maximum 20 custom templates."); return; }
    const template: TechnicalTemplateV4 = { id: `custom-${crypto.randomUUID()}`, name, builtIn: false, layout: workspace.layout, panels: workspace.panels.map(({ timeframe, chartType, indicators }) => ({ timeframe, chartType, indicators: indicators.map((item) => ({ ...item })) })), links: { ...workspace.links }, features: { ...workspace.features } };
    setWorkspace((current) => ({ ...current, customTemplates: [...current.customTemplates, template] }));
    setTemplateName(""); setTemplateMessage(`${name} saved locally.`);
  };
  const resetPreferences = () => { const next = createDefaultTechnicalWorkspaceV4(normalized); setWorkspace(next); setV5Preferences(DEFAULT_V5_PREFERENCES); setDrawingTool("cursor"); localStorage.removeItem(technicalV5StorageKey(normalized)); setResetArmed(false); };
  const updateRange = (range: TechnicalHistoricalRange, patch?: { from?: string | null; to?: string | null }) => setWorkspace((current) => {
    const selected = { ...(current.panelRanges[activePanel.id] ?? activeRange), range, ...patch, availability: "LOADING" as const, reason: null };
    const ids = current.syncRange ? current.panels.map((panel) => panel.id) : [activePanel.id];
    return { ...current, panelRanges: { ...current.panelRanges, ...Object.fromEntries(ids.map((id) => [id, selected])) } };
  });
  const updatePlanner = (patch: Partial<PositionPlannerInput>) => setWorkspace((current) => ({ ...current, planners: { ...current.planners, [plannerKey]: { ...(current.planners[plannerKey] ?? DEFAULT_POSITION_PLANNER), ...patch } } }));
  const requestFullscreen = async () => { setFullscreenError(""); try { if (!shellRef.current?.requestFullscreen) throw new Error("UNSUPPORTED"); await shellRef.current.requestFullscreen(); } catch { setFullscreenError("Fullscreen is unavailable in this browser context."); } };

  useEffect(() => {
    const bars = activeDataset?.data.bars ?? [];
    if (!bars.length) return;
    const start = bars[Math.max(0, bars.length - Math.min(80, bars.length))].timestamp;
    const end = bars.at(-1)!.timestamp;
    queueMicrotask(() => { setProfileStart((current) => bars.some((bar) => bar.timestamp === current) ? current : start); setProfileEnd((current) => bars.some((bar) => bar.timestamp === current) ? current : end); });
  }, [activeDataset]);

  const addProfile = (kind: "FIXED" | "ANCHORED") => {
    if (!activeDataset || activeProfileDefinitions.length >= MAX_TECHNICAL_PROFILES_PER_DATASET || !profileStart || (kind === "FIXED" && !profileEnd)) return;
    if (!Number.isInteger(profileBins) || profileBins < 4 || profileBins > 200 || !Number.isFinite(profileValueArea) || profileValueArea <= 0 || profileValueArea >= 100) { setTemplateMessage("Profile parameters: 4–200 bins and value area between 1% and 99%."); return; }
    if (kind === "FIXED" && Date.parse(profileEnd) < Date.parse(profileStart)) { setTemplateMessage("Fixed profile end must be after its start."); return; }
    const definition = { id: `profile-${crypto.randomUUID()}`, kind, startTimestamp: profileStart, ...(kind === "FIXED" ? { endTimestamp: profileEnd } : {}), binCount: profileBins, valueAreaPercent: profileValueArea / 100, visible: true } as const;
    setWorkspace((current) => ({ ...current, profiles: { ...current.profiles, [activeDrawingKey]: [...(current.profiles[activeDrawingKey] ?? []), definition].slice(0, MAX_TECHNICAL_PROFILES_PER_DATASET) } }));
    setTemplateMessage(`${kind === "FIXED" ? "Fixed Range" : "Anchored"} profile saved locally.`);
  };

  const activateTechnicalAlert = async () => {
    if (!activeDataset) return;
    setAlertBusy(true); setAlertMessage("");
    const nearest = mtfLevels[0] ?? activeLevels[0];
    const close = activeDataset.data.bars.at(-1)!.close;
    const parameters: Record<string, unknown> = alertCondition === "TECH_PRICE_CROSS_LEVEL" ? { level: alertValue || close, direction: "EITHER" }
      : ["TECH_PRICE_ENTER_ZONE", "TECH_PRICE_EXIT_ZONE"].includes(alertCondition) ? { low: nearest?.priceLow ?? close * 0.99, high: nearest?.priceHigh ?? close * 1.01 }
      : ["TECH_BOS_CONFIRMED", "TECH_CHOCH_CONFIRMED"].includes(alertCondition) ? { direction: "EITHER" }
      : alertCondition === "TECH_RSI_CROSS" ? { threshold: alertValue, direction: "EITHER" }
      : alertCondition === "TECH_MACD_CROSS_SIGNAL" ? { direction: "EITHER" }
      : ["TECH_DIVERGENCE_BULLISH", "TECH_DIVERGENCE_BEARISH"].includes(alertCondition) ? { indicator: "EITHER" }
      : alertCondition === "TECH_PRICE_CROSS_EMA" ? { period: Math.max(2, Math.min(250, Math.round(alertValue))), direction: "EITHER" }
      : alertCondition === "TECH_PRICE_CROSS_AVWAP" ? { anchorTimestamp: profileStart || activeDataset.data.bars[0].timestamp, direction: "EITHER" }
      : alertCondition === "TECH_LIQUIDITY_SWEEP" ? { side: "EITHER" }
      : alertCondition === "TECH_PRICE_ENTER_FVG" ? { direction: "EITHER" }
      : alertCondition === "TECH_PLANNER_ENTRY" ? { level: activePlanner.entry ?? close, direction: "EITHER" }
      : alertCondition === "TECH_PLANNER_STOP" ? { level: activePlanner.stop ?? close, direction: "EITHER" }
      : alertCondition === "TECH_PLANNER_TARGET" ? { level: activePlanner.targets[0] ?? close, target: 1, direction: "EITHER" }
      : { boundary: "POC", binCount: profileBins, valueAreaPercent: profileValueArea / 100, direction: "EITHER" };
    try {
      const response = await fetch("/api/account/alerts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: alertCondition, symbol: activePanel.symbol, name: activePanel.symbol, timeframe: activePanel.timeframe, parameters, cooldownMinutes: activePanel.timeframe === "1D" || activePanel.timeframe === "1W" ? 1_440 : 60 }) });
      const body = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message ?? "Technical monitoring could not be activated.");
      setAlertMessage("Daily server monitoring active. Intermediate intraday transitions may be missed between evaluations.");
    } catch (error) { setAlertMessage(error instanceof Error ? error.message : "Technical monitoring could not be activated."); }
    finally { setAlertBusy(false); }
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(tag ?? "")) return;
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "k") { event.preventDefault(); setCommandPaletteOpen((current) => !current); return; }
      if (event.key === "Escape") setDrawingTool("cursor");
      if (event.key.toLowerCase() === "r") resetViewRefs.current[activePanel.id]?.();
      if (event.key === "1") updateWorkspacePanel(activePanel.id, { timeframe: "1m" });
      if (event.key === "5") updateWorkspacePanel(activePanel.id, { timeframe: "5m" });
      if (event.key.toLowerCase() === "d") updateWorkspacePanel(activePanel.id, { timeframe: "1D" });
      if (event.key.toLowerCase() === "w") updateWorkspacePanel(activePanel.id, { timeframe: "1W" });
      if (event.key === "Delete" && selectedDrawingId) setActiveDrawings((current) => current.filter((drawing) => drawing.id !== selectedDrawingId));
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const enableAllInOne = () => { changeLayout("four-grid"); setWorkspace((current) => ({ ...current, links: { crosshair: true, symbol: true, timeframe: true }, features: { autoSupportResistance: true, volumeProfile: true, confluence: true, marketStructure: true, mtfSupportResistance: true, divergences: true, sessionLevels: true, structureSummary: true, liquidity: true, fairValueGaps: true, displacement: true, positionPlanner: true, crossAsset: true, eventTimeline: true, showHistoricalFvg: true }, panels: current.panels.map((panel) => ({ ...panel, indicators: panel.indicators.map((indicator) => ({ ...indicator, enabled: true })) })) })); };
  const freshness = activeDataset?.meta.freshnessType ?? (activeDataset?.data.isDelayed ? "DELAYED" : "UNAVAILABLE");
  const heroBars = activeDataset?.data.bars ?? [];
  const heroLast = heroBars.at(-1); const heroPrev = heroBars.at(-2);
  const heroQuote = activeDataset?.data.quote ?? null;
  const heroPrice = heroQuote?.price ?? heroLast?.close ?? null;
  const heroChange = heroQuote ? heroQuote.change : heroLast && heroPrev ? heroLast.close - heroPrev.close : null;
  const heroChangePct = heroQuote ? heroQuote.changePercent : heroChange !== null && heroPrev ? heroChange / heroPrev.close * 100 : null;
  const heroMa = (kind: "EMA" | "SMMA", period: number) => { if (!activeDataset) return null; const values = movingAverageOnVisibleHistory(activeDataset.data.calculationBars ?? heroBars, heroBars, { id: "hero", kind, period, color: "#fff", enabled: true }); return [...values].reverse().find((v) => v !== null) ?? null; };
  const heroEma50 = heroMa("EMA", 50); const heroEma200 = heroMa("EMA", 200); const heroSsma200 = heroMa("SMMA", 200);
  const heroRsi = heroBars.length ? [...calculateIndicatorSeries(activeDataset?.data.calculationBars ?? heroBars).rsi(14)].reverse().find((v) => v !== null) ?? null : null;
  const heroRecent = heroBars.slice(-60);
  const heroSupport = activeLevels.filter((l) => l.type === "SUPPORT" && (heroPrice === null || l.centerPrice < heroPrice)).sort((a, b) => b.centerPrice - a.centerPrice)[0]?.centerPrice
    ?? (heroRecent.length ? Math.min(...heroRecent.map((b) => b.low)) : null);
  const heroResistance = activeLevels.filter((l) => l.type === "RESISTANCE" && (heroPrice === null || l.centerPrice > heroPrice)).sort((a, b) => a.centerPrice - b.centerPrice)[0]?.centerPrice
    ?? (heroRecent.length ? Math.max(...heroRecent.map((b) => b.high)) : null);
  const fmt = (v: number | null | undefined, d = 2) => v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtPrice = (v: number | null) => { if (v === null || !Number.isFinite(v)) return "—"; const currency = activeDataset?.data.currency; try { return currency ? new Intl.NumberFormat(undefined, { style: "currency", currency }).format(v) : fmt(v); } catch { return `${currency ?? ""} ${fmt(v)}`.trim(); } };
  const applyFridayView = () => { changeLayout("single"); updateWorkspacePanel(activePanel.id, { chartType: "candlestick", timeframe: "1D", indicators: [
    { id: "ema-50", kind: "EMA", period: 50, color: "#2dd4bf", enabled: true },
    { id: "ema-200", kind: "EMA", period: 200, color: "#f59e0b", enabled: true },
    { id: "ssma-200", kind: "SMMA", period: 200, color: "#a78bfa", enabled: true },
    { id: "rsi-14", kind: "RSI", period: 14, color: "#a78bfa", enabled: true },
    { id: "volume", kind: "VOLUME", color: "#5267e8", enabled: false },
  ] }); setWorkspace((c) => ({ ...c, features: { ...c.features, autoSupportResistance: true } })); updateRange("1Y"); };
  const drawingInstruction = drawingTool === "cursor" ? "Scroll to zoom · drag to explore" : `${TECHNICAL_DRAWING_REGISTRY.find((item) => item.id === drawingTool)?.description ?? "Select chart anchors"}`;

  return <div className="container-shell technical-workspace technical-workspace-v2 technical-workspace-v3 technical-workspace-v4" ref={shellRef} data-testid="technical-chart-workspace">
    {commandPaletteOpen && <div className="technical-v4-command-backdrop" role="presentation" onPointerDown={() => setCommandPaletteOpen(false)}><section className="technical-v4-command" role="dialog" aria-modal="true" aria-label="Technical command palette" onPointerDown={(event) => event.stopPropagation()}><header><div><span>COMMAND PALETTE</span><strong>Technical V4</strong></div><button onClick={() => setCommandPaletteOpen(false)}>Esc</button></header><button onClick={() => { updateRange("MAX"); setCommandPaletteOpen(false); }}>Load maximum history <kbd>MAX</kbd></button><button onClick={() => { setWorkspace((current) => ({ ...current, features: { ...current.features, positionPlanner: true } })); setCommandPaletteOpen(false); }}>Open position planner</button><button onClick={() => { setWorkspace((current) => ({ ...current, features: { ...current.features, liquidity: true, fairValueGaps: true, displacement: true } })); setCommandPaletteOpen(false); }}>Enable structure intelligence</button><button onClick={() => { setWorkspace((current) => ({ ...current, features: { ...current.features, crossAsset: true } })); setCommandPaletteOpen(false); }}>Enable cross-asset context</button><footer>⌘/Ctrl + Shift + K · 1 / 5 / D / W · R reset view · Esc pointer</footer></section></div>}
    <header className="friday-chart-hero">
      <div className="friday-chart-brand"><img src="/friday-terminal-logo.webp" alt="Friday Terminal" /><div><strong>Friday Terminal</strong><span>MARKET INTELLIGENCE</span></div></div>
      <div className="friday-chart-symbol"><strong>{activePanel.symbol}</strong><span>{activeDataset?.data.exchange ?? "Exchange"} · {activeDataset?.data.currency ?? ""}</span></div>
      <div className="friday-chart-price"><strong>{fmtPrice(heroPrice)}</strong><span className={heroChange !== null && heroChange < 0 ? "down" : "up"}>{heroChange === null ? freshness : `${heroChange < 0 ? "▼" : "▲"} ${fmt(heroChangePct)}% ${freshness.toLowerCase()}`}</span></div>
      <nav className="friday-chart-ranges" aria-label="Chart range">{(["1D","5D","1M","3M","6M","1Y","MAX"] as const).map((r) => <button key={r} className={activeRange.range === r ? "active" : ""} onClick={() => updateRange(r)}>{r === "MAX" ? "ALL" : r}</button>)}</nav>
      <nav className="friday-chart-ranges" aria-label="Chart interval">{(["1D","1W"] as const).map((t) => <button key={t} className={activePanel.timeframe === t ? "active" : ""} onClick={() => updateWorkspacePanel(activePanel.id, { timeframe: t })}>{t}</button>)}</nav>
      <div className="friday-chart-session"><i />{activeDataset?.data.exchange ?? "Market"}<span>{activeDataset?.data.asOf ? new Date(activeDataset.data.asOf).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—"}</span></div>
      <button className="friday-view-button" onClick={applyFridayView}>Friday view</button>
    </header>
    <div className="friday-chart-legend" aria-label="Moving average legend">
      <span><i style={{ background: "#2dd4bf" }} />EMA 50 <b>{fmt(heroEma50)}</b></span>
      <span><i style={{ background: "#f59e0b" }} />EMA 200 <b>{fmt(heroEma200)}</b></span>
      <span><i style={{ background: "#a78bfa" }} />SSMA 200 <b>{fmt(heroSsma200)}</b></span>
      <span>RSI (14) <b>{fmt(heroRsi)}</b></span>
      <span className="friday-chart-source">{activeDataset?.meta.provider ?? activeDataset?.data.source ?? "Provider pending"} · {freshness}{activeDataset?.data.asOf ? ` · ${new Date(activeDataset.data.asOf).toLocaleString()}` : ""}</span>
    </div>
    <section className="technical-toolbar" aria-label="Technical chart toolbar">
      <div className="technical-control-group" aria-label="Chart type">
        {([ ["candlestick", CandlestickChart, "Candles"], ["heikin-ashi", CandlestickChart, "Heikin Ashi"], ["line", LineChart, "Line"], ["area", AreaChart, "Area"] ] as const).map(([value, Icon, label]) => <button key={value} className={activePanel.chartType === value ? "active" : ""} onClick={() => updateWorkspacePanel(activePanel.id, { chartType: value })} aria-pressed={activePanel.chartType === value}><Icon size={16}/>{label}</button>)}
      </div>
      <div className="technical-timeframes" aria-label="Timeframe">{TECHNICAL_TIMEFRAMES.map((value) => <button key={value} className={activePanel.timeframe === value ? "active" : ""} onClick={() => updateWorkspacePanel(activePanel.id, { timeframe: value })} aria-pressed={activePanel.timeframe === value}>{value}</button>)}</div>
      <div className="technical-range-selector" aria-label="Historical range"><span>Range</span>{TECHNICAL_HISTORICAL_RANGES.map((value) => <button key={value} className={activeRange.range === value ? "active" : ""} onClick={() => updateRange(value)} aria-pressed={activeRange.range === value}>{value === "CUSTOM" ? "Custom" : value}</button>)}</div>
      <div className="technical-layout-controls" aria-label="Chart layout">{([ ["single", "1"], ["two-vertical", "2V"], ["two-horizontal", "2H"], ["four-grid", "4"] ] as const).map(([layout, label]) => <button key={layout} className={workspace.layout === layout ? "active" : ""} aria-label={`${label} chart layout`} aria-pressed={workspace.layout === layout} onClick={() => changeLayout(layout)}><Grid2X2 size={14}/>{label}</button>)}</div>
      <div className="technical-toolbar-actions"><button onClick={toggleChartTheme} aria-pressed={chartThemeMode === "light"} title="Chart theme: dark is the default, light is optional">{chartThemeMode === "dark" ? "Light chart" : "Dark chart"}</button><button onClick={enableAllInOne} title="Enable every study, feature, link and the four-chart layout at once">All-in-one</button><button aria-label="View" title="Fit all data" onClick={() => resetViewRefs.current[activePanel.id]?.()}><RotateCcw size={16}/>Fit all data</button><button onClick={() => void requestFullscreen()}><Expand size={16}/>Full screen</button></div>
    </section>
    {activeRange.range === "CUSTOM" && <section className="technical-custom-range" aria-label="Custom historical range"><label>From<input type="date" value={activeRange.from ?? ""} max={activeRange.to ?? new Date().toISOString().slice(0, 10)} onChange={(event) => updateRange("CUSTOM", { from: event.target.value || null })}/></label><label>To<input type="date" value={activeRange.to ?? ""} min={activeRange.from ?? undefined} max={new Date().toISOString().slice(0, 10)} onChange={(event) => updateRange("CUSTOM", { to: event.target.value || null })}/></label><span>{activeRange.availability}{activeRange.reason ? ` · ${activeRange.reason}` : ""}</span></section>}
    {fullscreenError && <div className="technical-control-message" role="status">{fullscreenError}</div>}
    <section className="v5-chart-controls" aria-label="Advanced chart controls"><label>Price scale<select aria-label="Price scale" value={v5Preferences.priceScale} onChange={(event) => setV5Preferences((current) => ({ ...current, priceScale: event.target.value as V5Preferences["priceScale"] }))}>{["LINEAR", "LOGARITHMIC", "PERCENTAGE"].map((value) => <option key={value}>{value}</option>)}</select></label><button onClick={() => navigationRefs.current[activePanel.id]?.("FIT_VISIBLE")}>Fit visible data</button><button onClick={() => resetViewRefs.current[activePanel.id]?.()}>Reset viewport</button><label>Go to date<input aria-label="Go to chart date" type="date" value={goToDate} onChange={(event) => setGoToDate(event.target.value)}/></label><button onClick={() => setNavigationMessage(navigationRefs.current[activePanel.id]?.("DATE", goToDate) ? "" : "Date is outside the verified loaded history.")}>Go</button><button onClick={() => navigationRefs.current[activePanel.id]?.("LATEST")}>Latest candle</button><label><input type="checkbox" checked={v5Preferences.diagnostics} onChange={(event) => setV5Preferences((current) => ({ ...current, diagnostics: event.target.checked }))}/>Data diagnostics</label></section>
    {navigationMessage && <p role="status" className="technical-control-message">{navigationMessage}</p>}
    {activeDataset?.data.warmup?.status === "LIMITED" && <p className="technical-control-message" role="status">Indicator history is limited: {activeDataset.data.warmup.availableBars} earlier {activeDataset.data.timeframe} bars are available for {activeDataset.data.warmup.requestedBars} requested pre-roll bars. Studies begin only after their genuine seed window; convergence may be limited.</p>}
    {v5Preferences.diagnostics && activeDataset && <section className="v5-diagnostics" aria-label="Chart data diagnostics"><h2>Verified data coverage</h2><dl>{Object.entries({ Asset: activeDataset.data.symbol, Interval: activeDataset.data.timeframe, Range: activeDataset.data.requestedRange, Provider: activeDataset.meta.provider, Freshness: activeDataset.meta.freshnessType, "First bar": activeDataset.data.historyStart, "Last bar": activeDataset.data.historyEnd, Bars: activeDataset.data.bars.length, Coverage: activeDataset.data.coverage?.coverageStatus ?? "UNAVAILABLE", "Warmup bars": `${activeDataset.data.warmup?.availableBars ?? 0} / ${activeDataset.data.warmup?.requestedBars ?? 0} · ${activeDataset.data.warmup?.status ?? "LIMITED"}` }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value ?? "Unavailable")}</dd></div>)}</dl><p>{activeDataset.data.warmup?.policy}</p><p>Gaps are detected within observed sessions. Whole-session omissions and exchange early closes require official calendar verification; absence of trades is never filled with synthetic candles.</p>{activeDataset.data.coverage?.missingSegments.slice(0, 20).map((gap, index) => <p key={index}>{gap.from} → {gap.to}: {gap.reason}</p>)}<p>{activeDataset.data.rangeMessage}</p></section>}

    <section className="technical-v2-featurebar technical-v3-featurebar" aria-label="Technical V3 overlays">
      <label><input type="checkbox" checked={workspace.features.marketStructure} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, marketStructure: event.target.checked } }))}/>Market Structure</label>
      <label><input type="checkbox" checked={workspace.features.mtfSupportResistance} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, mtfSupportResistance: event.target.checked } }))}/>MTF S/R</label>
      <label><input type="checkbox" checked={workspace.features.divergences} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, divergences: event.target.checked } }))}/>Divergences</label>
      <label><input type="checkbox" checked={workspace.features.sessionLevels} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, sessionLevels: event.target.checked } }))}/>Session Levels</label>
      <label><input type="checkbox" checked={workspace.features.autoSupportResistance} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, autoSupportResistance: event.target.checked } }))}/>Auto S/R</label>
      <label><input type="checkbox" checked={workspace.features.volumeProfile} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, volumeProfile: event.target.checked } }))}/>Volume Profile</label>
      <label><input type="checkbox" checked={workspace.features.confluence} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, confluence: event.target.checked } }))}/>Confluence</label>
      <label><input type="checkbox" checked={workspace.features.liquidity} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, liquidity: event.target.checked } }))}/>Liquidity</label>
      <label><input type="checkbox" checked={workspace.features.fairValueGaps} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, fairValueGaps: event.target.checked } }))}/>FVG</label>
      <label><input type="checkbox" checked={workspace.features.displacement} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, displacement: event.target.checked } }))}/>Displacement</label>
      <label><input type="checkbox" checked={workspace.features.positionPlanner} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, positionPlanner: event.target.checked } }))}/>Planner</label>
      <label><input type="checkbox" checked={workspace.features.crossAsset} onChange={(event) => setWorkspace((current) => ({ ...current, features: { ...current.features, crossAsset: event.target.checked } }))}/>Context</label>
      <label><input type="checkbox" checked={workspace.syncRange} onChange={(event) => setWorkspace((current) => ({ ...current, syncRange: event.target.checked }))}/>Sync range</label>
      <label><input type="checkbox" checked={workspace.links.crosshair} onChange={(event) => setWorkspace((current) => ({ ...current, links: { ...current.links, crosshair: event.target.checked } }))}/>Link crosshair</label>
      <label><input type="checkbox" checked={workspace.links.symbol} onChange={(event) => setWorkspace((current) => ({ ...current, links: { ...current.links, symbol: event.target.checked } }))}/>Link symbol</label>
      <label><input type="checkbox" checked={workspace.links.timeframe} onChange={(event) => setWorkspace((current) => ({ ...current, links: { ...current.links, timeframe: event.target.checked } }))}/>Link timeframe</label>
    </section>

    <section className="technical-drawing-toolbar" aria-label="Advanced drawing tools">
      <button className={drawingTool === "cursor" ? "active" : ""} onClick={() => setDrawingTool("cursor")} aria-pressed={drawingTool === "cursor"} aria-label="Pointer" title="Pointer — scroll to zoom, drag to explore"><MousePointer2 size={19}/>Pointer</button>
      {TECHNICAL_DRAWING_REGISTRY.map((definition) => { const Icon = DRAWING_ICONS[definition.id] ?? Ruler; return <button key={definition.id} className={drawingTool === definition.id ? "active" : ""} onClick={() => setDrawingTool(definition.id)} aria-pressed={drawingTool === definition.id} aria-label={definition.label} title={`${definition.label} — ${definition.description}`}><Icon size={19}/>{definition.label}</button>; })}
      {drawingTool === "text" && <input aria-label="Drawing note" maxLength={120} value={drawingText} onChange={(event) => setDrawingText(sanitizeTechnicalNote(event.target.value))}/>}
    </section>

    <div className="technical-layout technical-layout-v2">
      <section className={`technical-chart-grid layout-${workspace.layout} ${maximizedPanelId ? "is-maximized" : ""}`} aria-label="Multi-chart workspace">
        {visiblePanels.map((panel) => {
          const panelRange = workspace.panelRanges[panel.id] ?? activeRange;
          const key = datasetRequestKey(panel.symbol, panel.timeframe, panelRange);
          const exactResponse = datasets[key];
          const response = exactResponse ?? (verifiedPanels[panel.id]?.data.symbol === panel.symbol ? verifiedPanels[panel.id] : null);
          const comparisons = response?.data.timeframe === panel.timeframe && exactResponse ? panel.comparisons.flatMap((comparison) => datasets[datasetRequestKey(comparison, panel.timeframe, panelRange)]?.data ?? []) : [];
          const panelDrawings = workspace.drawings[technicalDrawingKey(panel.symbol, response?.data.timeframe ?? panel.timeframe)] ?? [];
          const analytics = panelAnalytics[panel.id] ?? { levels: [], structure: null, divergences: [], advanced: null };
          return <article key={panel.id} className={`technical-chart-card technical-panel ${workspace.activePanelId === panel.id ? "active" : ""}`} onPointerDown={() => setWorkspace((current) => current.activePanelId === panel.id ? current : { ...current, activePanelId: panel.id })} data-panel-id={panel.id}>
            <div className="technical-chart-title technical-panel-header"><div><strong>{response?.data.symbol ?? panel.symbol} · {response?.data.requestedRange ?? panelRange.range} · {response?.data.timeframe ?? panel.timeframe}</strong><span>{response?.data.bars.length ?? 0} verified bars · {panel.chartType}{response?.data.historyStart ? ` · since ${new Date(response.data.historyStart).toLocaleDateString()}` : ""}</span>{!exactResponse && response && <small>Requested {panelRange.range} / {panel.timeframe} · showing previous verified {response.data.requestedRange} / {response.data.timeframe}</small>}</div><div><span>{panelRange.availability}</span><button aria-label={`${maximizedPanelId ? "Restore" : "Maximize"} ${panel.symbol} panel`} onClick={(event) => { event.stopPropagation(); setMaximizedPanelId((current) => current === panel.id ? null : panel.id); }}>{maximizedPanelId === panel.id ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}</button></div></div>
            {loadingKeys.includes(key) && !response && <div className="technical-empty" role="status" aria-busy="true"><BarChart3/><strong>Loading verified OHLCV…</strong><span>Connecting to the Friday server data layer.</span></div>}
            {errors[key] && !response && <div className="technical-empty" role="alert"><strong>Technical chart unavailable</strong><span>{errors[key]}</span><button className="button-solid" onClick={() => void load(true)}>Retry</button></div>}
            {response && <TechnicalTerminalChart
              dataset={response.data}
              priceScale={v5Preferences.priceScale}
              themeMode={chartThemeMode}
              onNavigationControls={(control) => { navigationRefs.current[panel.id] = control; }}
              comparisons={comparisons}
              chartType={panel.chartType}
              indicators={panel.indicators}
              drawings={panelDrawings}
              drawingTool={workspace.activePanelId === panel.id ? drawingTool : "cursor"}
              drawingText={drawingText}
              selectedDrawingId={workspace.activePanelId === panel.id ? selectedDrawingId : null}
              autoLevels={analytics.levels}
              showVolumeProfile={workspace.features.volumeProfile}
              marketStructure={analytics.structure}
              advancedStructure={analytics.advanced}
              positionPlan={panel.id === activePanel.id && workspace.features.positionPlanner ? positionPlan : null}
              structureDensity={workspace.structureDensity}
              mtfLevels={workspace.features.mtfSupportResistance ? mtfLevels : EMPTY_MTF_LEVELS}
              divergences={analytics.divergences}
              rangedProfiles={panel.id === activePanel.id ? rangedProfiles : EMPTY_RANGED_PROFILES}
              sessionAnalytics={workspace.features.sessionLevels && panel.id === activePanel.id ? sessionAnalytics : null}
              panelId={panel.id}
              viewportKey={`${panel.id}:${response.data.symbol}:${response.data.timeframe}:${response.data.requestedRange}:${response.data.coverage?.requestedFrom ?? ""}`}
              linkedCrosshair={workspace.links.crosshair ? linkedCrosshair : null}
              onCrosshairTime={handleCrosshairTime}
              onCreateDrawing={(drawing) => {
                const drawingKey = technicalDrawingKey(panel.symbol, response.data.timeframe);
                setWorkspace((current) => ({ ...current, drawings: { ...current.drawings, [drawingKey]: [...(current.drawings[drawingKey] ?? []), drawing].slice(-100) } }));
                setSelectedDrawingId(drawing.id);
              }}
              onResetView={(reset) => { resetViewRefs.current[panel.id] = reset; }}
            />}
            {loadingKeys.includes(key) && response && <div className="technical-refreshing" role="status">Loading {panelRange.range} · last verified snapshot remains visible…</div>}
            {errors[key] && response && <div className="technical-inline-warning" role="status">Latest {panelRange.range} request failed. Last verified snapshot remains visible.</div>}
          </article>;
        })}
      </section>

      <aside className="friday-chart-rail" aria-label="Price and key levels">
        <section><h2>Price</h2><dl>
          <div><dt>Open</dt><dd>{fmt(heroQuote?.open ?? heroLast?.open)}</dd></div><div><dt>High</dt><dd>{fmt(heroQuote?.dayHigh ?? heroLast?.high)}</dd></div>
          <div><dt>Low</dt><dd>{fmt(heroQuote?.dayLow ?? heroLast?.low)}</dd></div><div><dt>Close</dt><dd>{fmt(heroPrice)}</dd></div>
          <div><dt>Change</dt><dd className={heroChange !== null && heroChange < 0 ? "down" : "up"}>{heroChange === null ? "—" : `${fmt(heroChange)} (${fmt(heroChangePct)}%)`}</dd></div>
          <div><dt>Volume</dt><dd>{(heroQuote?.volume ?? heroLast?.volume) != null ? Intl.NumberFormat(undefined, { notation: "compact" }).format((heroQuote?.volume ?? heroLast?.volume)!) : "—"}</dd></div>
        </dl></section>
        <section><h2>Key Levels</h2><dl>
          <div><dt>Resistance</dt><dd className="down">{fmt(heroResistance, 1)}</dd></div>
          <div><dt>Support</dt><dd className="up">{fmt(heroSupport, 1)}</dd></div>
        </dl><small>Auto · nearest qualified swing levels</small></section>
        <section><h2>Moving Averages</h2><dl>
          <div><dt><i style={{ background: "#2dd4bf" }} />EMA 50</dt><dd>{fmt(heroEma50)}</dd></div>
          <div><dt><i style={{ background: "#f59e0b" }} />EMA 200</dt><dd>{fmt(heroEma200)}</dd></div>
          <div><dt><i style={{ background: "#a78bfa" }} />SSMA 200</dt><dd>{fmt(heroSsma200)}</dd></div>
        </dl></section>
        <section className="friday-rsi-card"><h2>RSI (14)</h2><strong>{fmt(heroRsi)}</strong><span>{heroRsi === null ? "Unavailable" : heroRsi >= 70 ? "Overbought" : heroRsi <= 30 ? "Oversold" : "Neutral · Watch"}</span><div className="friday-rsi-scale"><i style={{ left: `${Math.max(0, Math.min(100, heroRsi ?? 50))}%` }} /></div><small>30 Oversold · 70 Overbought</small></section>
      </aside>
      <aside className="technical-sidebar">
        <section className="technical-v4-productivity"><header><div><span>TECHNICAL WATCHLIST</span><strong>Recent assets</strong></div><small>⌘⇧K</small></header><div className="technical-chips">{workspace.recentSymbols.map((item) => <button key={item} onClick={() => updateWorkspacePanel(activePanel.id, { symbol: item })}>{item}</button>)}</div><p>Recent technical assets stay local to this browser. Use the command palette for workspace actions.</p></section>
        <section><header><div><span>ACTIVE PANEL</span><strong>Configuration</strong></div><ChevronDown size={16}/></header><div className="technical-panel-fields"><input aria-label="Panel symbol" value={activePanel.symbol} onChange={(event) => updateWorkspacePanel(activePanel.id, { symbol: event.target.value.toUpperCase().replace(/[^A-Z0-9.^=-]/g, "").slice(0, 31) })}/><select aria-label="Panel timeframe" value={activePanel.timeframe} onChange={(event) => updateWorkspacePanel(activePanel.id, { timeframe: event.target.value as TechnicalTimeframe })}>{TECHNICAL_TIMEFRAMES.map((value) => <option key={value}>{value}</option>)}</select></div></section>
        <IndicatorManagerV5 indicators={activePanel.indicators} timeframe={activePanel.timeframe} onChange={(indicators) => updateWorkspacePanel(activePanel.id, { indicators })}/>
        <section><header><div><span>COMPARE</span><strong>Rebased performance</strong></div><small>{activePanel.comparisons.length}/3</small></header><div className="technical-compare"><input aria-label="Compare symbol" placeholder="SPY" value={compareInput} onChange={(event) => setCompareInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") addComparison(); }}/><button aria-label="Add comparison" onClick={addComparison} disabled={activePanel.comparisons.length >= 3}><Plus size={16}/></button></div><div className="technical-chips">{activePanel.comparisons.map((comparison) => <button key={comparison} onClick={() => updateWorkspacePanel(activePanel.id, { comparisons: activePanel.comparisons.filter((item) => item !== comparison) })}>{comparison} ×</button>)}</div><p>Comparisons are rebased to 0%. Identical panel requests share one in-flight operation.</p></section>
        <section><header><div><span>DRAWINGS</span><strong>Symbol + timeframe</strong></div><small>{activeDrawings.length}</small></header>{activeDrawings.length ? <div className="technical-drawing-list">{activeDrawings.map((drawing, index) => <div key={drawing.id} className={selectedDrawingId === drawing.id ? "selected" : ""}><button onClick={() => setSelectedDrawingId(drawing.id)}>{drawingLabel(drawing, index)}</button><button aria-label={`Toggle drawing ${index + 1}`} onClick={() => setActiveDrawings((current) => current.map((item) => item.id === drawing.id ? { ...item, visible: !item.visible } : item))}>{drawing.visible ? "ON" : "OFF"}</button><button aria-label={`Delete drawing ${index + 1}`} onClick={() => setActiveDrawings((current) => current.filter((item) => item.id !== drawing.id))}><Trash2 size={14}/></button></div>)}</div> : <p>No drawings saved for {activePanel.timeframe}.</p>}<button className="technical-clear" disabled={!activeDrawings.length} onClick={() => setActiveDrawings(() => [])}><Eraser size={15}/>Clear timeframe</button></section>
        <section><header><div><span>STRUCTURE</span><strong>Label density</strong></div><small>{activeStructure?.events.length ?? 0} events</small></header><select aria-label="Market structure label density" value={workspace.structureDensity} onChange={(event) => setWorkspace((current) => ({ ...current, structureDensity: event.target.value as "MAJOR" | "ALL" }))}><option value="MAJOR">Major only</option><option value="ALL">All confirmed</option></select><p>Pivots render only after their right-side confirmation window. BOS and CHOCH use closing-price breaks.</p></section>
        <section className="technical-profile-builder"><header><div><span>VOLUME PROFILES</span><strong>Fixed & anchored</strong></div><small>{activeProfileDefinitions.length}/{MAX_TECHNICAL_PROFILES_PER_DATASET}</small></header><div className="technical-profile-fields"><label>Start<TechnicalProfileDateSelect label="Profile start" options={profileDateOptions} value={profileStart} onChange={setProfileStart}/></label><label>End<TechnicalProfileDateSelect label="Profile end" options={profileDateOptions} value={profileEnd} onChange={setProfileEnd}/></label><label>Bins<input aria-label="Profile bin count" type="number" min="4" max="200" value={profileBins} onChange={(event) => setProfileBins(Number(event.target.value))}/></label><label>Value area %<input aria-label="Profile value area percent" type="number" min="1" max="99" value={profileValueArea} onChange={(event) => setProfileValueArea(Number(event.target.value))}/></label></div><div className="technical-profile-actions"><button disabled={!activeDataset || activeProfileDefinitions.length >= MAX_TECHNICAL_PROFILES_PER_DATASET} onClick={() => addProfile("FIXED")}>+ Fixed Range</button><button disabled={!activeDataset || activeProfileDefinitions.length >= MAX_TECHNICAL_PROFILES_PER_DATASET} onClick={() => addProfile("ANCHORED")}>+ Anchored</button></div><div className="technical-profile-list">{activeProfileDefinitions.map((profile) => <div key={profile.id}><button aria-label={`Toggle ${profile.kind} profile`} onClick={() => setWorkspace((current) => ({ ...current, profiles: { ...current.profiles, [activeDrawingKey]: (current.profiles[activeDrawingKey] ?? []).map((item) => item.id === profile.id ? { ...item, visible: !item.visible } : item) } }))}>{profile.kind} · {profile.visible ? "ON" : "OFF"}</button><button aria-label={`Delete ${profile.kind} profile`} onClick={() => setWorkspace((current) => ({ ...current, profiles: { ...current.profiles, [activeDrawingKey]: (current.profiles[activeDrawingKey] ?? []).filter((item) => item.id !== profile.id) } }))}><Trash2 size={14}/></button></div>)}</div><p>Bar-based estimate; POC/VAH/VAL recalculate locally without provider requests.</p></section>
        {workspace.features.positionPlanner && <section className="technical-v4-planner"><header><div><span>POSITION PLANNER</span><strong>{positionPlan.status}</strong></div><small>{activePlanner.side}</small></header><div className="technical-v4-segment"><button className={activePlanner.side === "LONG" ? "active" : ""} onClick={() => updatePlanner({ side: "LONG" })}>Long</button><button className={activePlanner.side === "SHORT" ? "active" : ""} onClick={() => updatePlanner({ side: "SHORT" })}>Short</button></div><div className="technical-v4-field-grid"><label>Entry<input aria-label="Planner entry" type="number" step="any" value={activePlanner.entry ?? ""} onChange={(event) => updatePlanner({ entry: event.target.value ? Number(event.target.value) : null })}/></label><label>Stop<input aria-label="Planner stop" type="number" step="any" value={activePlanner.stop ?? ""} onChange={(event) => updatePlanner({ stop: event.target.value ? Number(event.target.value) : null })}/></label>{activePlanner.targets.map((target, index) => <label key={index}>Target {index + 1}<input aria-label={`Planner target ${index + 1}`} type="number" step="any" value={target ?? ""} onChange={(event) => { const targets = [...activePlanner.targets]; targets[index] = event.target.value ? Number(event.target.value) : null; updatePlanner({ targets }); }}/></label>)}<label>Account size<input aria-label="Planner account size" type="number" min="0" step="any" value={activePlanner.accountSize ?? ""} onChange={(event) => updatePlanner({ accountSize: event.target.value ? Number(event.target.value) : null })}/></label><label>Risk %<input aria-label="Planner risk percent" type="number" min="0.01" max="100" step="0.01" value={activePlanner.riskPercent ?? ""} onChange={(event) => updatePlanner({ riskPercent: event.target.value ? Number(event.target.value) : null })}/></label></div><label><input type="checkbox" checked={activePlanner.fractional} onChange={(event) => updatePlanner({ fractional: event.target.checked })}/>Fractional quantity</label><div className="technical-v4-metrics"><span>Risk<strong>{positionPlan.riskPercent === null ? "—" : `${positionPlan.riskPercent.toFixed(2)}%`}</strong></span><span>Quantity<strong>{positionPlan.quantity?.toFixed(activePlanner.fractional ? 4 : 0) ?? "—"}</strong></span><span>Notional<strong>{positionPlan.notional?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "—"}</strong></span>{positionPlan.targets.map((target) => <span key={target.index}>T{target.index}<strong>{target.riskReward.toFixed(2)}R</strong></span>)}</div>{positionPlan.reason && <p>{positionPlan.reason.replaceAll("_", " ")}</p>}</section>}
        {(workspace.features.liquidity || workspace.features.fairValueGaps || workspace.features.displacement || workspace.features.eventTimeline) && <section className="technical-v4-structure"><header><div><span>ADVANCED STRUCTURE</span><strong>Confirmed only</strong></div><small>{activeAdvancedStructure?.timeline.length ?? 0} events</small></header><div className="technical-v4-metrics"><span>Liquidity<strong>{activeAdvancedStructure?.liquidityZones.length ?? 0}</strong></span><span>Sweeps<strong>{activeAdvancedStructure?.sweeps.length ?? 0}</strong></span><span>FVG open<strong>{activeAdvancedStructure?.fairValueGaps.filter((gap) => gap.status !== "FILLED").length ?? 0}</strong></span><span>Displacement<strong>{activeAdvancedStructure?.displacements.length ?? 0}</strong></span></div>{workspace.features.eventTimeline && <div className="technical-v4-timeline">{activeAdvancedStructure?.timeline.slice(-12).reverse().map((event) => <button key={event.id} onClick={() => setLinkedCrosshair({ sourcePanelId: "timeline", timestamp: event.timestamp })}><i className={event.direction.toLowerCase()}/><span>{event.type.replaceAll("_", " ")}</span><small>{new Date(event.timestamp).toLocaleDateString()}</small></button>)}</div>}<p>Events appear only when confirmation data is available. FVG lifecycle never uses future observations.</p></section>}
        {workspace.features.crossAsset && <section className="technical-v4-context"><header><div><span>CROSS-ASSET CONTEXT</span><strong>{crossAsset?.context ?? "LOADING"}</strong></div><small>{benchmarkSymbol}</small></header><div className="technical-compare"><input aria-label="Benchmark symbol" value={benchmarkSymbol} onChange={(event) => setWorkspace((current) => ({ ...current, benchmarks: { ...current.benchmarks, [activePanel.id]: event.target.value.toUpperCase().replace(/[^A-Z0-9.^=-]/g, "").slice(0, 31) } }))}/></div><div className="technical-v4-metrics"><span>Beta<strong>{crossAsset?.beta?.toFixed(2) ?? "—"}</strong></span><span>Correlation 20<strong>{crossAsset?.points.at(-1)?.correlation20?.toFixed(2) ?? "—"}</strong></span><span>Correlation 60<strong>{crossAsset?.points.at(-1)?.correlation60?.toFixed(2) ?? "—"}</strong></span><span>Relative vol<strong>{crossAsset?.relativeVolatility?.toFixed(2) ?? "—"}</strong></span></div><p>{crossAsset?.status === "INSUFFICIENT_DATA" ? "Insufficient overlapping history. Missing dates are never fabricated." : `Normalized to 100 on ${crossAsset?.overlapStart ? new Date(crossAsset.overlapStart).toLocaleDateString() : "the first overlapping observation"}.`}</p></section>}
        <section><header><div><span>TEMPLATES</span><strong>Workspace presets</strong></div><small>{workspace.favoriteTemplateIds.length} favorites</small></header><div className="technical-template-grid technical-v4-templates">{[...BUILT_IN_TECHNICAL_TEMPLATES_V4, ...workspace.customTemplates].map((template) => <div key={template.id}><button aria-label={`Apply ${template.name} template`} onClick={() => applyTemplate(template)}>{template.name}</button><button aria-label={`${workspace.favoriteTemplateIds.includes(template.id) ? "Remove" : "Add"} ${template.name} favorite`} onClick={() => setWorkspace((current) => ({ ...current, favoriteTemplateIds: current.favoriteTemplateIds.includes(template.id) ? current.favoriteTemplateIds.filter((id) => id !== template.id) : [...current.favoriteTemplateIds, template.id].slice(-12) }))}>{workspace.favoriteTemplateIds.includes(template.id) ? "★" : "☆"}</button></div>)}</div><div className="technical-template-save"><input aria-label="Template name" placeholder="My setup" value={templateName} onChange={(event) => setTemplateName(event.target.value)}/><button aria-label="Save custom template" onClick={saveTemplate}><Save size={15}/></button></div>{templateMessage && <p role="status">{templateMessage}</p>}</section>
        <section aria-label="Technical alert builder"><header><div><span>SERVER ALERT</span><strong>Typed condition registry</strong></div><small>Daily scheduler</small></header><select aria-label="Technical alert condition" value={alertCondition} onChange={(event) => setAlertCondition(event.target.value as TechnicalAlertConditionId)}>{TECHNICAL_ALERT_CONDITIONS.map((value) => <option key={value} value={value}>{TECHNICAL_ALERT_REGISTRY[value].label}</option>)}</select>{["TECH_PRICE_CROSS_LEVEL", "TECH_RSI_CROSS", "TECH_PRICE_CROSS_EMA"].includes(alertCondition) && <input className="technical-alert-value" aria-label="Technical alert numeric parameter" type="number" step="any" value={alertValue} onChange={(event) => setAlertValue(Number(event.target.value))}/>}<button className="technical-clear" disabled={alertBusy || !activeDataset} onClick={() => void activateTechnicalAlert()}>{alertBusy ? "Activating…" : "Activate monitoring"}</button>{alertMessage && <p role="status">{alertMessage}</p>}<p>Authenticated, user-scoped daily monitoring. Intraday rules observe only the state available at each daily evaluation and may miss intermediate crossings. Stale or unavailable data is deferred; delayed data remains labelled in notification history. Cooldown suppressions are recorded. No arbitrary expressions.</p></section>
      </aside>
    </div>

    {workspace.features.structureSummary && <section className="technical-mtf-matrix" aria-label="Multi-timeframe market structure matrix"><header><div><span>MARKET STRUCTURE V1</span><strong>{activeStructure?.state ?? "INSUFFICIENT_DATA"}</strong></div><small>Confirmed pivots · no lookahead</small></header><div>{mtfStructure.map((row) => <article key={row.timeframe}><span>{row.timeframe}</span><strong>{row.state}</strong><small>{row.asOf ? new Date(row.asOf).toLocaleString() : "Data unavailable"}</small></article>)}</div>{activeStructure?.activeRange && <p>Active range {activeStructure.activeRange.low.toFixed(2)}–{activeStructure.activeRange.high.toFixed(2)} · protected low {activeStructure.protectedLow?.price.toFixed(2) ?? "—"} · protected high {activeStructure.protectedHigh?.price.toFixed(2) ?? "—"}.</p>}</section>}
    {workspace.features.sessionLevels && <section className="technical-session-summary" aria-label="Session analytics"><strong>{sessionAnalytics?.status === "AVAILABLE" ? "Equity session levels" : "Session levels unavailable"}</strong>{sessionAnalytics?.status === "AVAILABLE" ? <span>PDH {sessionAnalytics.previousDayHigh?.toFixed(2)} · PDL {sessionAnalytics.previousDayLow?.toFixed(2)} · PDC {sessionAnalytics.previousClose?.toFixed(2)} · Open {sessionAnalytics.todayOpen?.toFixed(2)} · OR15 {sessionAnalytics.openingRange15 ? `${sessionAnalytics.openingRange15.low.toFixed(2)}–${sessionAnalytics.openingRange15.high.toFixed(2)}` : "N/A"} · OR30 {sessionAnalytics.openingRange30 ? `${sessionAnalytics.openingRange30.low.toFixed(2)}–${sessionAnalytics.openingRange30.high.toFixed(2)}` : "N/A"}</span> : <span>{sessionAnalytics?.semantics === "CRYPTO_24_7" ? "Crypto trades 24/7; equity opening-session semantics are intentionally omitted." : sessionAnalytics?.reason?.replaceAll("_", " ") ?? "Verified intraday data unavailable."}</span>}</section>}
    {workspace.features.confluence && confluence && <section className="technical-summary" aria-label="Technical confluence summary"><article><span>V4 CONFLUENCE</span><strong>{confluenceV4.score}/100 · {confluenceV4.label}</strong><p>Descriptive alignment score, never a win probability.</p></article><article><span>STRUCTURE</span><strong>{confluence.structure}</strong><p>{confluence.reasons[0] ?? "Insufficient verified history."}</p></article><article><span>MOMENTUM</span><strong>{confluence.momentum}</strong><p>{confluence.reasons[1] ?? "Momentum input unavailable."}</p></article><article><span>VOLATILITY</span><strong>{confluence.volatility}</strong><p>{confluence.reasons[2] ?? "ATR context unavailable."}</p></article><article><span>RELATIVE CONTEXT</span><strong>{crossAsset?.context ?? "UNAVAILABLE"}</strong><p>{crossAsset?.status === "AVAILABLE" ? `Versus ${benchmarkSymbol}.` : "Enable Context for benchmark analytics."}</p></article><article><span>DISCLOSURE</span><strong>DESCRIPTIVE</strong><p>Not an outcome probability or recommendation.</p></article></section>}
    {workspace.features.autoSupportResistance && <section className="technical-levels-summary" aria-label="Automatic support and resistance details">{activeLevels.length ? activeLevels.map((level) => <article key={level.id}><strong>{level.type} · {level.centerPrice.toFixed(2)}</strong><span>Score {level.score}/100 · {level.touches} touches · {level.status}</span><small>{Math.abs(level.distancePct).toFixed(2)}% from current price · last test {new Date(level.lastTouch).toLocaleDateString()}</small></article>) : <p>Auto S/R unavailable: INSUFFICIENT_HISTORY or no qualified levels.</p>}</section>}
    <footer className="technical-disclosure"><span>technical-v5.0.0 · deterministic · point-in-time · no lookahead</span><button onClick={() => resetArmed ? resetPreferences() : setResetArmed(true)} aria-label={resetArmed ? "Confirm reset local workspace" : "Reset local workspace"}><RotateCcw size={14}/>{resetArmed ? "Confirm reset" : "Reset local workspace"}</button><p>{drawingInstruction}. V1–V4 workspace storage remains recoverable. Structure, confluence and position sizing are descriptive research tools, not trade recommendations or outcome probabilities.</p></footer>
  </div>;
}
