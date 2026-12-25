export type Signal = "BUY" | "HOLD" | "SELL";
export type DataSource = "yahoo" | "fmp" | "alpha-vantage" | "massive" | "eodhd" | "finnhub" | "coingecko" | "twelvedata" | "sec-edgar" | "esef" | "bargo" | "capitol-exposed" | "calculated" | "mock" | "unavailable";

export interface InstrumentRef {
  market: string;
  symbol: string;
}

export interface BrandIdentity {
  name: string;
  suffix: string;
  tagline: string;
}

export interface QuoteSnapshot {
  price: number;
  change: number;
  changePercent: number;
  dayLow: number;
  dayHigh: number;
  volume: number;
  currency: string;
  marketStatus: string;
  open?: number;
  previousClose?: number;
  marketCap?: number;
  asOf?: string;
  isDelayed?: boolean;
  source?: DataSource;
  provider?: string;
  sourceTimestamp?: string | null;
  fetchedAt?: string;
  freshnessType?: "REALTIME" | "NEAR_REALTIME" | "DELAYED" | "CACHED" | "END_OF_DAY" | "STALE" | "UNAVAILABLE";
  delaySeconds?: number | null;
  bid?: number | null;
  ask?: number | null;
}

export interface InstrumentProfile extends InstrumentRef {
  name: string;
  currency: string;
  country: string;
  category: string;
  sector: string;
  classifications: string[];
  quote: QuoteSnapshot;
  earnings: {
    daysUntil: number;
    dateLabel: string;
    consensusEps: number;
  };
  description?: string;
  exchange?: string;
  quoteType?: string;
  source?: DataSource;
}

export interface TimePoint {
  label: string;
  value: number;
  comparison?: number;
  volume?: number;
  buy?: number;
  sell?: number;
}

export interface SeasonalityPoint {
  week: number;
  current: number;
  average: number;
  analogue: number;
}

export interface AnnualPerformancePoint {
  year: string;
  value: number;
}

export interface FinancialPoint {
  year: string;
  sales: number | null;
  income: number | null;
  cashFlow: number | null;
  roe: number | null;
  debt: number | null;
  margin: number | null;
}

export interface InsiderTransaction {
  id: number;
  date: string;
  insider: string;
  role: string;
  security: string;
  transaction: "Sale" | "Purchase";
  value: number;
  shares: number;
}

export interface PoliticalTrade {
  id: number | string;
  name: string;
  role: string;
  party?: string;
  region: string;
  type: "BUY" | "SELL" | "EXCHANGE" | "OTHER";
  published: string;
  traded: string;
  amount: string;
  amountLevel: number;
  asset?: string;
  ownership?: string | null;
  disclosureDelayDays?: number | null;
  capitalGains?: number | null;
  sourceUrl?: string | null;
}

export interface NewsArticle {
  id: number;
  title: string;
  source: string;
  date: string;
  url?: string;
}

export interface CalendarDay {
  day: number;
  signal: Signal;
  events: number;
}

export interface WatchlistEntry {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  signal: Signal;
  currency?: string;
  market?: string;
  source?: DataSource;
}

export interface PortfolioPosition {
  symbol: string;
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  currency?: string;
}

export interface SearchInstrument {
  symbol: string;
  name: string;
  type: "Stock" | "ETF" | "Index" | "Forex" | "Crypto";
  venue: string;
  price: number;
  href: string;
  currency?: string;
  changePercent?: number;
  volume?: number | null;
  marketCap?: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  asOf?: string;
  isDelayed?: boolean;
  source?: DataSource;
}

export interface ShellSearchResult {
  name: string;
  meta: string;
  href: string;
}

export interface ShellData {
  brand: BrandIdentity;
  primaryInstrument: InstrumentRef;
  searchResults: ShellSearchResult[];
  marketStatus: string;
  marketClosesIn: string;
  source?: DataSource;
}

export interface MarketPulseItem {
  name: string;
  value: string;
  change: string;
}

export interface DashboardData {
  greetingName: string;
  pulse: MarketPulseItem[];
  watchlist: WatchlistEntry[];
  spotlight: InstrumentProfile;
  spotlightSeries: TimePoint[];
  portfolioValue: number | null;
  monthlyPortfolioChange: number | null;
  signalSummary: string;
  constructivePercent: number | null;
  upcomingEvents: number | null;
  briefTitle: string;
  briefBody: string;
  source?: DataSource;
  demoSections?: string[];
}

export interface ReturnPeriod {
  label: string;
  value: number;
}

export interface OverviewData {
  priceSeries: TimePoint[];
  drawdownSeries: TimePoint[];
  annualPerformance: AnnualPerformancePoint[];
  dividendSeries: TimePoint[];
  returns: ReturnPeriod[];
  insiderTransactions: InsiderTransaction[];
  insiderTotalActivity: number;
  source?: DataSource;
  unavailableSections?: string[];
}

export interface SeasonalityData {
  series: SeasonalityPoint[];
  bestMonth: string;
  positiveYearsPercent: number;
  averageReturn: number;
  bias: string;
  source?: DataSource;
  window?: string;
  quality?: string;
  sampleSize?: number;
  disclaimer?: string;
}

export interface PatternCase {
  id: number | string;
  direction: "bullish" | "bearish" | "neutral";
  start: string;
  end: string;
  performance: number;
  drop: number;
  rise: number;
  similarity?: number;
  rank?: number;
}

export interface PatternData {
  series: TimePoint[];
  probability: { bullish: number | null; bearish: number | null; neutral?: number | null };
  robustness: number | null;
  strength: string;
  assessment: string;
  correlatedEvent: {
    trade: string;
    date: string;
    performance: number | null;
    maxDrop: number | null;
    maxRise?: number | null;
    similarity?: number | null;
  };
  cases: PatternCase[];
  modelVersion?: string;
  qualityStatus?: string;
  referenceDate?: string | null;
  source?: DataSource;
}

export interface MomentumMetric {
  label: string;
  value: number;
}

export interface MomentumData {
  mood: string;
  assessment: string;
  metrics: MomentumMetric[];
  dpoSeries: TimePoint[];
  oscillatorSeries: TimePoint[];
  source?: DataSource;
}

export interface SummaryMetric {
  label: string;
  value: string;
}

export interface FairValueMetric {
  label: string;
  value: number;
}

export interface RatioMetric {
  label: string;
  value: string;
  comparison: string;
}

export interface StatementRow {
  label: string;
  values: Array<number | null>;
}

export interface Transcript {
  period: string;
  date: string;
  title: string;
  paragraphs: { speaker: string; text: string }[];
}

export interface RevenueProduct {
  name: string;
  value: number;
  color: string;
}

export interface RevenueYear {
  year: number;
  compute: number;
  data: number;
  networking: number;
  gaming: number;
}

export interface FundamentalsData {
  summaryColumns: SummaryMetric[][];
  financials: FinancialPoint[];
  fairValues: FairValueMetric[];
  averageFairValue: number;
  fairValueUpsidePercent: number;
  scoreSeries: TimePoint[];
  solidityScore: number;
  sharesSeries: TimePoint[];
  valueSignals: SummaryMetric[];
  products: RevenueProduct[];
  revenueByYear: RevenueYear[];
  ratios: RatioMetric[];
  statementPeriods: Array<number | string>;
  statementRows: StatementRow[];
  transcripts: Transcript[];
  source?: DataSource;
  unavailableSections?: string[];
}

export interface PoliticalData {
  chartSeries: TimePoint[];
  trades: PoliticalTrade[];
  source?: DataSource;
  fetchedAt?: string;
}

export interface NewsData {
  recaps: string[];
  articles: NewsArticle[];
  source?: DataSource;
}

export interface CalendarData {
  monthLabel: string;
  days: CalendarDay[];
  selectedEventTitle: string;
  selectedEventDescription: string;
}

export interface PortfolioData {
  positions: PortfolioPosition[];
  totalReturn: number;
  dayChangePercent: number;
}
