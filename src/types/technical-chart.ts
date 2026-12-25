import type { ApiMeta, MarketChartPoint } from "./market-api";

export const TECHNICAL_V1_MODEL_VERSION = "technical-v1.0.0" as const;
export const TECHNICAL_CHART_MODEL_VERSION = "technical-v2.0.0" as const;
export const TECHNICAL_V3_MODEL_VERSION = "technical-v3.0.0" as const;
export const TECHNICAL_V4_MODEL_VERSION = "technical-v4.0.0" as const;

export type TechnicalTimeframe = "1m" | "5m" | "15m" | "30m" | "1h" | "4h" | "1D" | "1W";
export type TechnicalChartType = "candlestick" | "line" | "area" | "heikin-ashi";
export type TechnicalPricePolicy = "ADJUSTED_OHLC" | "RAW_OHLC";
export type TechnicalIndicatorKind = "SMA" | "SMMA" | "EMA" | "BOLLINGER" | "RSI" | "MACD" | "ATR" | "VWAP" | "VOLUME" | "SUPERTREND" | "ADX" | "DONCHIAN" | "ATR_STOP";

export interface TechnicalIndicatorConfig {
  id: string;
  kind: TechnicalIndicatorKind;
  period?: number;
  color: string;
  enabled: boolean;
  source?: "close" | "open" | "high" | "low" | "hl2" | "hlc3" | "ohlc4";
  lineWidth?: 1 | 2 | 3 | 4;
  multiplier?: number;
  mode?: "LONG" | "SHORT" | "AUTO";
}

export interface TechnicalHistoryCoverage {
  requestedFrom: string;
  requestedTo: string;
  actualFrom: string | null;
  actualTo: string | null;
  interval: TechnicalTimeframe;
  barCount: number;
  coverageStatus: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" | "LOADING" | "STALE";
  provider: string;
  freshness: string;
  missingSegments: Array<{ from: string; to: string; reason: string }>;
  limitations: string[];
}

export interface TechnicalAvailability {
  timeframe: TechnicalTimeframe;
  available: boolean;
  reason: string | null;
  calculated: boolean;
}

export interface TechnicalChartDataset {
  symbol: string;
  currency: string;
  exchange: string;
  timeframe: TechnicalTimeframe;
  modelVersion: typeof TECHNICAL_CHART_MODEL_VERSION;
  pricePolicy: TechnicalPricePolicy;
  bars: MarketChartPoint[];
  availability: TechnicalAvailability[];
  isDelayed: boolean;
  asOf: string | null;
  source: string;
  range?: Exclude<TechnicalHistoricalRange, "CUSTOM">;
  requestedRange?: TechnicalHistoricalRange;
  historyStart?: string | null;
  historyEnd?: string | null;
  rangeAvailability?: TechnicalRangeAvailability;
  rangeMessage?: string | null;
  calculationBars?: MarketChartPoint[];
  coverage?: TechnicalHistoryCoverage;
  warmup?: { requestedBars: number; availableBars: number; status: "READY" | "LIMITED"; policy: string };
  /** Canonical current quote: header, rail and last bar all read this price. */
  quote?: { price: number; change: number; changePercent: number; previousClose: number | null; open: number | null; dayHigh: number | null; dayLow: number | null; volume: number | null; marketState: string; asOf: string | null; provider: string } | null;
}

export interface TechnicalChartResponse {
  data: TechnicalChartDataset;
  meta: ApiMeta;
}

export interface TechnicalSeriesPoint {
  timestamp: string;
  value: number | null;
}

export interface BollingerSeries {
  middle: Array<number | null>;
  upper: Array<number | null>;
  lower: Array<number | null>;
}

export interface MacdSeries {
  macd: Array<number | null>;
  signal: Array<number | null>;
  histogram: Array<number | null>;
}

export type TechnicalCapability =
  | "HEIKIN_ASHI"
  | "FIB_RETRACEMENT"
  | "FIB_EXTENSION"
  | "AUTO_SUPPORT_RESISTANCE"
  | "VOLUME_PROFILE"
  | "ANCHORED_VWAP"
  | "MULTI_CHART"
  | "ADVANCED_DRAWINGS"
  | "TEMPLATES"
  | "CONFLUENCE";

export type TechnicalDrawingType =
  | "horizontal"
  | "trend"
  | "horizontal-ray"
  | "vertical"
  | "rectangle"
  | "fib-retracement"
  | "fib-extension"
  | "text"
  | "anchored-vwap"
  | "ray"
  | "parallel-channel"
  | "pitchfork";

export type TechnicalDrawingTool = "cursor" | TechnicalDrawingType;

export interface TechnicalDrawingPoint {
  timestamp: string;
  price: number;
}

export interface TechnicalDrawing {
  id: string;
  type: TechnicalDrawingType;
  points: TechnicalDrawingPoint[];
  text?: string;
  visible: boolean;
  createdAt: string;
}

export type TechnicalLayout = "single" | "two-vertical" | "two-horizontal" | "four-grid";

export interface TechnicalPanelState {
  id: string;
  symbol: string;
  timeframe: TechnicalTimeframe;
  chartType: TechnicalChartType;
  indicators: TechnicalIndicatorConfig[];
  comparisons: string[];
}

export interface TechnicalLinkState {
  crosshair: boolean;
  symbol: boolean;
  timeframe: boolean;
}

export interface TechnicalFeatureState {
  autoSupportResistance: boolean;
  volumeProfile: boolean;
  confluence: boolean;
}

export interface TechnicalWorkspaceV2 {
  version: 2;
  layout: TechnicalLayout;
  activePanelId: string;
  panels: TechnicalPanelState[];
  links: TechnicalLinkState;
  features: TechnicalFeatureState;
  drawings: Record<string, TechnicalDrawing[]>;
  customTemplates: TechnicalTemplate[];
}

export interface TechnicalTemplate {
  id: string;
  name: string;
  builtIn: boolean;
  layout: TechnicalLayout;
  panels: Array<Pick<TechnicalPanelState, "timeframe" | "chartType" | "indicators">>;
  links: TechnicalLinkState;
  features: TechnicalFeatureState;
}

export interface HeikinAshiPoint extends MarketChartPoint {
  derived: true;
}

export interface FibonacciLevel {
  ratio: number;
  price: number;
}

export type TechnicalLevelStatus = "ACTIVE" | "TESTING" | "BROKEN" | "FLIPPED" | "STALE";

export interface TechnicalLevel {
  id: string;
  type: "SUPPORT" | "RESISTANCE";
  priceLow: number;
  priceHigh: number;
  centerPrice: number;
  score: number;
  touches: number;
  firstTouch: string;
  lastTouch: string;
  status: TechnicalLevelStatus;
  distancePct: number;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  modelVersion: "technical-levels-v1.0.0";
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  centerPrice: number;
  volume: number;
  valueArea: boolean;
}

export interface VolumeProfileResult {
  status: "AVAILABLE" | "UNAVAILABLE";
  reason: string | null;
  bins: VolumeProfileBin[];
  poc: number | null;
  vah: number | null;
  val: number | null;
  totalVolume: number;
  valueAreaPercent: number;
  methodology: "UNIFORM_BAR_RANGE_ALLOCATION";
  modelVersion: "volume-profile-v1.0.0";
}

export interface TechnicalConfluence {
  status: "COMPLETE" | "PARTIAL";
  alignment: "HIGH" | "MEDIUM" | "LOW";
  trend: "BULLISH" | "NEUTRAL" | "BEARISH" | "UNAVAILABLE";
  momentum: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | "UNAVAILABLE";
  volatility: "LOW" | "NORMAL" | "HIGH" | "UNAVAILABLE";
  structure: string;
  volume: string;
  reasons: string[];
  modelVersion: "technical-confluence-v1.0.0";
}

export type MarketStructureState = "UPTREND" | "DOWNTREND" | "RANGE" | "TRANSITION" | "INSUFFICIENT_DATA";
export type MarketStructureSwingLabel = "HH" | "HL" | "LH" | "LL" | "H" | "L";
export type MarketStructureHierarchy = "MINOR" | "MAJOR";

export interface MarketStructureSwing {
  id: string;
  index: number;
  confirmationIndex: number;
  timestamp: string;
  confirmationTimestamp: string;
  price: number;
  kind: "HIGH" | "LOW";
  hierarchy: MarketStructureHierarchy;
  label: MarketStructureSwingLabel;
  prominenceAtr: number;
}

export interface MarketStructureEvent {
  id: string;
  type: "BOS" | "CHOCH";
  direction: "BULLISH" | "BEARISH";
  timestamp: string;
  price: number;
  confirmationTimestamp: string;
  availableAt: string;
  swingId: string;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  structureBefore: MarketStructureState;
  structureAfter: MarketStructureState;
  modelVersion: "market-structure-v1.0.0";
}

export interface MarketStructureResult {
  status: "AVAILABLE" | "UNAVAILABLE";
  reason: string | null;
  state: MarketStructureState;
  swings: MarketStructureSwing[];
  events: MarketStructureEvent[];
  protectedHigh: MarketStructureSwing | null;
  protectedLow: MarketStructureSwing | null;
  activeRange: { high: number; low: number } | null;
  modelVersion: "market-structure-v1.0.0";
}

export interface MtfStructureRow {
  timeframe: TechnicalTimeframe;
  state: MarketStructureState;
  protectedHigh: number | null;
  protectedLow: number | null;
  asOf: string | null;
}

export interface MtfTechnicalLevel {
  id: string;
  type: "SUPPORT" | "RESISTANCE";
  priceLow: number;
  priceHigh: number;
  centerPrice: number;
  timeframes: TechnicalTimeframe[];
  touches: number;
  score: number;
  higherTimeframeWeight: number;
  confluenceCount: number;
  status: TechnicalLevelStatus;
  modelVersion: "mtf-technical-levels-v1.0.0";
}

export type TechnicalDivergenceType = "REGULAR_BULLISH" | "REGULAR_BEARISH";
export type TechnicalDivergenceIndicator = "RSI" | "MACD";

export interface TechnicalDivergencePivot {
  timestamp: string;
  price: number;
  indicatorValue: number;
  confirmationTimestamp: string;
}

export interface TechnicalDivergence {
  id: string;
  type: TechnicalDivergenceType;
  indicator: TechnicalDivergenceIndicator;
  direction: "BULLISH" | "BEARISH";
  pricePivot1: TechnicalDivergencePivot;
  pricePivot2: TechnicalDivergencePivot;
  indicatorPivot1: number;
  indicatorPivot2: number;
  confirmedAt: string;
  strength: number;
  modelVersion: "technical-divergence-v1.0.0";
}

export interface TechnicalDivergenceResult {
  status: "AVAILABLE" | "UNAVAILABLE";
  reason: string | null;
  divergences: TechnicalDivergence[];
  modelVersion: "technical-divergence-v1.0.0";
}

export interface TechnicalProfileDefinition {
  id: string;
  kind: "FIXED" | "ANCHORED";
  startTimestamp: string;
  endTimestamp?: string;
  binCount: number;
  valueAreaPercent: number;
  visible: boolean;
}

export interface RangedVolumeProfileResult extends VolumeProfileResult {
  kind: "FIXED" | "ANCHORED";
  rangeStart: string | null;
  rangeEnd: string | null;
}

export interface TechnicalSessionAnalytics {
  status: "AVAILABLE" | "UNAVAILABLE";
  reason: string | null;
  semantics: "EQUITY_SESSION" | "CRYPTO_24_7";
  previousDayHigh: number | null;
  previousDayLow: number | null;
  previousClose: number | null;
  todayOpen: number | null;
  openingRange15: { high: number; low: number } | null;
  openingRange30: { high: number; low: number } | null;
  sessionDate: string | null;
}

export interface TechnicalFeatureStateV3 extends TechnicalFeatureState {
  marketStructure: boolean;
  mtfSupportResistance: boolean;
  divergences: boolean;
  sessionLevels: boolean;
  structureSummary: boolean;
}

export interface TechnicalTemplateV3 extends Omit<TechnicalTemplate, "features"> {
  features: TechnicalFeatureStateV3;
}

export interface TechnicalWorkspaceV3 extends Omit<TechnicalWorkspaceV2, "version" | "features" | "customTemplates"> {
  version: 3;
  features: TechnicalFeatureStateV3;
  customTemplates: TechnicalTemplateV3[];
  profiles: Record<string, TechnicalProfileDefinition[]>;
  structureDensity: "MAJOR" | "ALL";
}

export interface TechnicalConfluenceV2 {
  structure: "BULLISH" | "BEARISH" | "RANGE" | "TRANSITION" | "UNAVAILABLE";
  higherTimeframeAlignment: "ALIGNED" | "MIXED" | "OPPOSED" | "UNAVAILABLE";
  momentum: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | "UNAVAILABLE";
  volatility: "LOW" | "NORMAL" | "HIGH" | "UNAVAILABLE";
  volumeLocation: "ABOVE_POC" | "BELOW_POC" | "AT_VALUE_AREA" | "UNAVAILABLE";
  divergence: "BULLISH" | "BEARISH" | "NONE" | "UNAVAILABLE";
  keyZone: "TESTING_SUPPORT" | "TESTING_RESISTANCE" | "NONE" | "UNAVAILABLE";
  overallAlignment: "HIGH" | "MEDIUM" | "LOW" | "PARTIAL";
  reasons: string[];
  modelVersion: "technical-confluence-v2.0.0";
}

export type TechnicalHistoricalRange = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "5Y" | "10Y" | "MAX" | "CUSTOM";
export type TechnicalRangeAvailability = "AVAILABLE" | "PARTIAL" | "UNAVAILABLE" | "LOADING" | "STALE";

export interface TechnicalRangeSelection {
  range: TechnicalHistoricalRange;
  from: string | null;
  to: string | null;
}

export interface TechnicalPanelRangeState extends TechnicalRangeSelection {
  availability: TechnicalRangeAvailability;
  reason: string | null;
}

export type PositionSide = "LONG" | "SHORT";
export interface PositionPlannerInput {
  side: PositionSide;
  entry: number | null;
  stop: number | null;
  targets: Array<number | null>;
  accountSize: number | null;
  riskPercent: number | null;
  atr: number | null;
  fractional: boolean;
}
export interface PositionPlannerTarget {
  index: number;
  price: number;
  reward: number;
  rewardPercent: number;
  riskReward: number;
}
export interface PositionPlannerResult {
  status: "VALID" | "INVALID" | "INCOMPLETE";
  reason: string | null;
  side: PositionSide;
  entry: number | null;
  stop: number | null;
  risk: number | null;
  riskPercent: number | null;
  atrDistance: number | null;
  riskCapital: number | null;
  quantity: number | null;
  wholeQuantity: number | null;
  notional: number | null;
  targets: PositionPlannerTarget[];
  modelVersion: "position-planner-v1.0.0";
}

export interface TechnicalSwingQuality {
  swingId: string;
  score: number;
  label: "LOW" | "MEDIUM" | "HIGH";
  contributors: string[];
}
export interface TechnicalLiquidityZone {
  id: string;
  side: "BUY_SIDE" | "SELL_SIDE";
  low: number;
  high: number;
  touches: number;
  createdAt: string;
  availableAt: string;
  status: "ACTIVE" | "SWEPT";
}
export interface TechnicalLiquiditySweep {
  id: string;
  zoneId: string;
  side: TechnicalLiquidityZone["side"];
  direction: "BULLISH" | "BEARISH";
  timestamp: string;
  price: number;
  availableAt: string;
}
export interface TechnicalDisplacement {
  id: string;
  direction: "BULLISH" | "BEARISH";
  timestamp: string;
  score: number;
  bodyAtr: number;
  relativeVolume: number | null;
  availableAt: string;
}
export interface TechnicalFairValueGap {
  id: string;
  direction: "BULLISH" | "BEARISH";
  low: number;
  high: number;
  createdAt: string;
  availableAt: string;
  status: "OPEN" | "PARTIAL" | "FILLED";
  filledPercent: number;
  filledAt: string | null;
}
export interface TechnicalStructureTimelineEvent {
  id: string;
  type: "BOS" | "CHOCH" | "LIQUIDITY_SWEEP" | "DISPLACEMENT" | "FVG_CREATED" | "FVG_FILLED";
  direction: "BULLISH" | "BEARISH";
  timestamp: string;
  price: number;
  description: string;
  availableAt: string;
}
export interface TechnicalStructureV4Result {
  status: "AVAILABLE" | "UNAVAILABLE";
  reason: string | null;
  swingQuality: TechnicalSwingQuality[];
  liquidityZones: TechnicalLiquidityZone[];
  sweeps: TechnicalLiquiditySweep[];
  displacements: TechnicalDisplacement[];
  fairValueGaps: TechnicalFairValueGap[];
  timeline: TechnicalStructureTimelineEvent[];
  modelVersion: "technical-structure-v4.0.0";
}

export interface TechnicalCrossAssetPoint { timestamp: string; asset: number; benchmark: number; relativeStrength: number; correlation20: number | null; correlation60: number | null; }
export interface TechnicalCrossAssetResult {
  status: "AVAILABLE" | "INSUFFICIENT_DATA";
  reason: string | null;
  benchmark: string;
  points: TechnicalCrossAssetPoint[];
  beta: number | null;
  assetVolatility: number | null;
  benchmarkVolatility: number | null;
  relativeVolatility: number | null;
  alignmentMethod: "UTC_SESSION_DATE" | "UTC_ISO_WEEK" | "EXACT_TIMESTAMP";
  annualizationPeriods: number;
  annualizationMethod: "SQRT_OBSERVATIONS_PER_YEAR";
  context: "OUTPERFORMING" | "UNDERPERFORMING" | "NEUTRAL" | "UNAVAILABLE";
  overlapStart: string | null;
  overlapEnd: string | null;
  modelVersion: "cross-asset-v1.1.0";
}

export interface TechnicalConfluenceContributor { id: string; label: string; value: number; weight: number; explanation: string; }
export interface TechnicalConfluenceV4 {
  status: "AVAILABLE" | "PARTIAL";
  score: number;
  label: "LOW" | "MODERATE" | "HIGH";
  contributors: TechnicalConfluenceContributor[];
  disclosure: "DESCRIPTIVE_NOT_PROBABILITY";
  modelVersion: "technical-confluence-v4.0.0";
}

export interface TechnicalFeatureStateV4 extends TechnicalFeatureStateV3 {
  liquidity: boolean;
  fairValueGaps: boolean;
  displacement: boolean;
  positionPlanner: boolean;
  crossAsset: boolean;
  eventTimeline: boolean;
  showHistoricalFvg: boolean;
}
export interface TechnicalTemplateV4 extends Omit<TechnicalTemplate, "features"> { features: TechnicalFeatureStateV4; favorite?: boolean; }
export interface TechnicalWorkspaceV4 extends Omit<TechnicalWorkspaceV3, "version" | "features" | "customTemplates"> {
  version: 4;
  features: TechnicalFeatureStateV4;
  customTemplates: TechnicalTemplateV4[];
  panelRanges: Record<string, TechnicalPanelRangeState>;
  syncRange: boolean;
  planners: Record<string, PositionPlannerInput>;
  benchmarks: Record<string, string>;
  favoriteTemplateIds: string[];
  recentSymbols: string[];
}
