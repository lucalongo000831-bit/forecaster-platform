import "server-only";

import type { FinancialDataProvider } from "./financial-data-provider";
import { brandIdentity } from "@/config/brand";
import { financialProviderRouter } from "@/providers";
import { providerCached } from "@/providers/cache";
import { providerResult } from "@/providers/metadata";
import { analyticalClose, annualPerformance, drawdowns, periodReturns, relativeStrengthIndex, simpleMovingAverage, toTimeSeries } from "./yahoo/analytics";
import { instrumentHref, marketSlug, normalizeSymbol } from "./yahoo/symbol-resolver";
import { canFallback, safeServerLog } from "./yahoo/errors";
import { analyzeTechnical } from "@/engines/technical";
import { analyzeFundamentals, statementValue } from "@/engines/fundamental";
import { getSeasonalityAnalysis } from "@/services/analysis/seasonality-service";
import { getPatternAnalysis } from "@/services/analysis/pattern-service";
import { canonicalCryptoSymbol } from "@/lib/instrument-identity";
import type {
  DashboardData,
  FundamentalsData,
  NewsData,
  OverviewData,
  PoliticalData,
  FinancialPoint,
  InstrumentProfile,
  InstrumentRef,
  MarketChartDto,
  MomentumData,
  PatternData,
  SearchInstrument,
  SeasonalityData,
  ShellData,
  Signal,
  SummaryMetric,
  WatchlistEntry,
} from "@/types";

const DEFAULT_SYMBOL = "NVDA";
const DEFAULT_REF: InstrumentRef = { market: "nasdaq", symbol: DEFAULT_SYMBOL };
const WATCHLIST_SYMBOLS = ["AAPL", "MSFT", "NVDA", "TSLA"];
const DISCOVERY_SYMBOLS = [
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "AMD", "MU",
  "ASML", "QCOM", "MRVL", "CRDO", "ARM", "SMCI", "PLTR", "COIN", "NFLX", "ORCL",
  "CRM", "ADBE", "INTC", "TSM", "SPY", "QQQ", "DIA", "IWM", "GLD", "TLT",
  "^GSPC", "^NDX", "^DJI", "BTC-USD", "ETH-USD", "ENI.MI", "STLAM.MI", "ISP.MI", "UCG.MI", "RACE.MI",
];
const SHELL_SEARCH_RESULTS: ShellData["searchResults"] = [
  ["Apple Inc.", "AAPL", "NASDAQ", "EQUITY"],
  ["Microsoft Corporation", "MSFT", "NASDAQ", "EQUITY"],
  ["NVIDIA Corporation", "NVDA", "NASDAQ", "EQUITY"],
  ["Tesla, Inc.", "TSLA", "NASDAQ", "EQUITY"],
  ["SPDR S&P 500 ETF Trust", "SPY", "NYSEARCA", "ETF"],
  ["S&P 500", "^GSPC", "INDEX", "INDEX"],
  ["Bitcoin USD", "BTC-USD", "CRYPTO", "CRYPTOCURRENCY"],
  ["Eni S.p.A.", "ENI.MI", "MILAN", "EQUITY"],
  ["Stellantis N.V.", "STLAM.MI", "MILAN", "EQUITY"],
].map(([name, symbol, exchange, type]) => ({ name, meta: `${symbol} · ${exchange}`, href: instrumentHref(symbol, exchange, type) }));

function refSymbol(ref: InstrumentRef) {
  const decoded = decodeURIComponent(ref.symbol);
  return normalizeSymbol(canonicalCryptoSymbol(decoded, { market: ref.market }) ?? decoded);
}
function signal(change: number): Signal { return change >= 0.75 ? "BUY" : change <= -0.75 ? "SELL" : "HOLD"; }
function compact(value: number | null, currency?: string) {
  if (value === null) return "Dato non disponibile";
  const formatted = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);
  return currency ? `${formatted} ${currency}` : formatted;
}
function numberText(value: number | null, suffix = "") { return value === null ? "Dato non disponibile" : `${value.toFixed(2)}${suffix}`; }
function quoteType(type: string): SearchInstrument["type"] {
  if (type === "ETF" || type === "MUTUALFUND") return "ETF";
  if (type === "INDEX") return "Index";
  if (type === "CURRENCY") return "Forex";
  if (type === "CRYPTOCURRENCY") return "Crypto";
  return "Stock";
}

export class YahooFinanceProvider implements FinancialDataProvider {
  private async fallback<T>(operation: string, symbol: string | undefined, real: () => Promise<T>, unavailable?: () => Promise<T>): Promise<T> {
    try { return await real(); }
    catch (error) {
      if (!canFallback(error)) throw error;
      safeServerLog(`${operation}:fallback`, symbol, error);
      if (unavailable) return unavailable();
      throw error;
    }
  }

  async getBrand() { return brandIdentity; }

  async getShellData() {
    const brand = await this.getBrand();
    return { brand, primaryInstrument: DEFAULT_REF, searchResults: SHELL_SEARCH_RESULTS, marketStatus: "Market status loading", marketClosesIn: "Updating in background", source: "calculated" as const };
  }

  async getWatchlist(): Promise<WatchlistEntry[]> {
    return this.fallback<WatchlistEntry[]>("watchlist", undefined, async () => {
      const quotes = (await financialProviderRouter.quotes(WATCHLIST_SYMBOLS)).data;
      return quotes.map((quote) => ({
        symbol: quote.symbol,
        name: quote.name,
        price: quote.price,
        changePercent: quote.changePercent,
        signal: signal(quote.changePercent),
        currency: quote.currency,
        market: marketSlug(quote.exchange, quote.quoteType),
        source: quote.source,
      }));
    }, async () => []);
  }

  async getSearchUniverse(): Promise<SearchInstrument[]> {
    return this.fallback<SearchInstrument[]>("discovery", undefined, async () => {
      const quotes = (await financialProviderRouter.quotes(DISCOVERY_SYMBOLS)).data;
      return quotes.map((quote) => ({
        symbol: quote.symbol,
        name: quote.name,
        type: quoteType(quote.quoteType),
        venue: quote.exchange,
        price: quote.price,
        currency: quote.currency,
        href: instrumentHref(quote.symbol, quote.exchange, quote.quoteType),
        changePercent: quote.changePercent,
        volume: quote.volume,
        marketCap: quote.marketCap,
        dayHigh: quote.dayHigh,
        dayLow: quote.dayLow,
        asOf: quote.asOf ?? undefined,
        isDelayed: quote.isDelayed,
        source: quote.source,
      }));
    }, async () => []);
  }

  async getInstrument(ref: InstrumentRef): Promise<InstrumentProfile> {
    const symbol = refSymbol(ref);
    return this.fallback<InstrumentProfile>("instrument", symbol, async () => {
      const [quoteResult, profile] = await Promise.all([
        financialProviderRouter.quote(symbol),
        financialProviderRouter.profile(symbol).then((result) => result.data).catch((error) => {
          safeServerLog("profile:partial", symbol, error);
          return null;
        }),
      ]);
      const quote = quoteResult.data;
      return {
        market: marketSlug(quote.exchange, quote.quoteType),
        symbol,
        name: profile?.name ?? quote.name,
        currency: quote.currency,
        country: profile?.country ?? "Dato non disponibile",
        category: quoteType(quote.quoteType),
        sector: profile?.sector ?? profile?.industry ?? "Dato non disponibile",
        classifications: [quoteType(quote.quoteType), quote.exchange, profile?.industry].filter((item): item is string => Boolean(item)),
        quote: {
          price: quote.price,
          change: quote.change,
          changePercent: quote.changePercent,
          dayLow: quote.dayLow ?? quote.price,
          dayHigh: quote.dayHigh ?? quote.price,
          volume: quote.volume ?? 0,
          currency: quote.currency,
          marketStatus: quote.marketState === "REGULAR" ? "Market open" : "Market closed",
          open: quote.open ?? undefined,
          previousClose: quote.previousClose ?? undefined,
          marketCap: quote.marketCap ?? undefined,
          asOf: quote.asOf ?? undefined,
          isDelayed: quote.isDelayed,
          source: quote.source,
          provider: quoteResult.meta.provider,
          sourceTimestamp: quoteResult.meta.sourceTimestamp,
          fetchedAt: quoteResult.meta.fetchedAt,
          freshnessType: quoteResult.meta.freshnessType,
          delaySeconds: quoteResult.meta.delaySeconds,
          bid: quote.bid,
          ask: quote.ask,
        },
        earnings: { daysUntil: 0, dateLabel: "Dato non disponibile", consensusEps: 0 },
        description: profile?.description ?? undefined,
        exchange: quote.exchange,
        quoteType: quote.quoteType,
        source: quoteResult.meta.provider,
      };
    });
  }

  private async longChart(symbol: string): Promise<MarketChartDto> { return (await financialProviderRouter.chart(symbol, "MAX")).data; }

  async getOverview(ref: InstrumentRef) {
    const symbol = refSymbol(ref);
    return this.fallback<OverviewData>("overview", symbol, async () => {
      const chart = await this.longChart(symbol);
      return {
        priceSeries: toTimeSeries(chart.points),
        drawdownSeries: drawdowns(chart.points),
        annualPerformance: annualPerformance(chart.points),
        dividendSeries: [],
        returns: periodReturns(chart.points),
        insiderTransactions: [],
        insiderTotalActivity: 0,
        source: "calculated" as const,
        unavailableSections: ["Dividends history", "Insider transactions"],
      };
    });
  }

  async getSeasonality(ref: InstrumentRef): Promise<SeasonalityData> {
    const symbol = refSymbol(ref);
    return this.fallback<SeasonalityData>("seasonality", symbol, async () => {
      const analysis = await getSeasonalityAnalysis(symbol, "20Y");
      const best = [...analysis.monthly].filter((item) => item.mean !== null).sort((a, b) => (b.mean as number) - (a.mean as number))[0];
      const annualReturns = analysis.annualReturns;
      const averageReturn = annualReturns.length ? annualReturns.reduce((sum, value) => sum + value, 0) / annualReturns.length : 0;
      return {
        series: analysis.monthly.map((item) => ({ week: (item.key - 1) * 4 + 1, current: analysis.currentYearMonthlyReturns[item.key] ?? item.mean ?? 0, average: item.mean ?? 0, analogue: item.median ?? 0 })),
        bestMonth: best?.label ?? "Dato non disponibile",
        positiveYearsPercent: annualReturns.length ? annualReturns.filter((value) => value > 0).length / annualReturns.length * 100 : 0,
        averageReturn,
        bias: averageReturn > 1 ? "Bullish" : averageReturn < -1 ? "Bearish" : "Neutral",
        source: "calculated",
        window: analysis.window,
        quality: analysis.quality,
        sampleSize: analysis.observations,
        disclaimer: analysis.disclaimer,
      };
    });
  }

  async getPatterns(ref: InstrumentRef): Promise<PatternData> {
    const symbol = refSymbol(ref);
    return this.fallback<PatternData>("patterns", symbol, async () => {
      const analysis = await getPatternAnalysis(symbol, { lookback: "1M" });
      const entryPrice = analysis.reference.entryPrice ?? 1;
      const mostPath = analysis.mostCorrelated?.normalizedFuturePath ?? analysis.historicalObservedPath;
      const longByObservation = new Map(analysis.averageLong?.points.map((point) => [point.observation, point.value]) ?? []);
      const shortByObservation = new Map(analysis.averageShort?.points.map((point) => [point.observation, point.value]) ?? []);
      const mostCorrelated = analysis.mostCorrelated;
      return {
        series: mostPath.map((point) => ({
          label: point.date ?? `T+${point.observation}`,
          value: entryPrice * (1 + point.value),
          comparison: longByObservation.has(point.observation) ? entryPrice * (1 + longByObservation.get(point.observation)!) : undefined,
          sell: shortByObservation.has(point.observation) ? entryPrice * (1 + shortByObservation.get(point.observation)!) : undefined,
        })),
        probability: { bullish: analysis.probability.bullish, bearish: analysis.probability.bearish, neutral: analysis.probability.neutral },
        robustness: analysis.robustness.stars,
        strength: `${analysis.strength.classification}${analysis.strength.direction === "UNCERTAIN" ? "" : ` ${analysis.strength.direction}`}`,
        assessment: analysis.quality.status === "AVAILABLE"
          ? `${analysis.matchedEvents.length} de-correlated historical analogues · minimum similarity ${analysis.quality.minimumSimilarity}% · descriptive research, not a forecast.`
          : `${analysis.quality.status}: no probability is published until the minimum valid sample is available.`,
        correlatedEvent: mostCorrelated ? { trade: mostCorrelated.direction, date: mostCorrelated.matchEndDate, performance: mostCorrelated.performance * 100, maxDrop: mostCorrelated.maxDrop * 100, maxRise: mostCorrelated.maxRise * 100, similarity: mostCorrelated.similarity } : { trade: "Dato non disponibile", date: "—", performance: null, maxDrop: null, maxRise: null, similarity: null },
        cases: analysis.matchedEvents.map((event) => ({ id: event.id, direction: event.direction.toLowerCase() as "bullish" | "bearish" | "neutral", start: event.startDate, end: event.outcomeEndDate, performance: event.performance * 100, drop: event.maxDrop * 100, rise: event.maxRise * 100, similarity: event.similarity, rank: event.rank })),
        modelVersion: analysis.modelVersion,
        qualityStatus: analysis.quality.status,
        referenceDate: analysis.reference.resolvedDate,
        source: "calculated",
      };
    });
  }

  async getMomentum(ref: InstrumentRef): Promise<MomentumData> {
    const symbol = refSymbol(ref);
    return this.fallback<MomentumData>("momentum", symbol, async () => {
      const points = (await financialProviderRouter.chart(symbol, "5Y", "1d")).data.points;
      const values = points.map(analyticalClose);
      const analysis = analyzeTechnical(symbol, points);
      const rsi = relativeStrengthIndex(values);
      const sma20 = simpleMovingAverage(values, 20);
      const sma50 = simpleMovingAverage(values, 50);
      const latest = values.at(-1) ?? 0;
      const latestRsi = analysis.momentum.rsi14.value ?? 50;
      const distance20 = sma20.at(-1) ? (latest / sma20.at(-1)! - 1) * 100 : 0;
      const mood = latestRsi >= 70 ? "Overbought" : latestRsi <= 30 ? "Oversold" : "Neutral";
      return {
        mood,
        assessment: `Technical score ${analysis.score.toFixed(1)}/100 · ${analysis.modelVersion} · ${analysis.observations} observations.`,
        metrics: [{ label: "RSI (14)", value: latestRsi }, { label: "vs SMA 20", value: distance20 }, { label: "ATR (14)", value: analysis.volatility.atr14.value ?? 0 }],
        dpoSeries: points.map((point, index) => ({ label: point.timestamp.slice(0, 10), value: analyticalClose(point) - sma20[index], comparison: analyticalClose(point) - sma50[index] })),
        oscillatorSeries: points.map((point, index) => ({ label: point.timestamp.slice(0, 10), value: (rsi[index] - 50) * 2 })),
        source: "calculated",
      };
    });
  }

  async getFundamentals(ref: InstrumentRef): Promise<FundamentalsData> {
    const symbol = refSymbol(ref);
    return this.fallback<FundamentalsData>("fundamentals", symbol, async () => {
      const [fundamentalsResult, quoteResult, incomeResult, balanceResult, cashFlowResult, ratiosResult, analystResult] = await Promise.all([
        financialProviderRouter.fundamentals(symbol),
        financialProviderRouter.quote(symbol),
        financialProviderRouter.statements(symbol, "income", "annual", 6).catch(() => null),
        financialProviderRouter.statements(symbol, "balance-sheet", "annual", 6).catch(() => null),
        financialProviderRouter.statements(symbol, "cash-flow", "annual", 6).catch(() => null),
        financialProviderRouter.ratios(symbol, "annual", 6).catch(() => null),
        financialProviderRouter.analystConsensus(symbol).catch(() => null),
      ]);
      const fundamentals = fundamentalsResult.data;
      const quote = quoteResult.data;
      const analysis = analyzeFundamentals({ symbol, summary: fundamentals, income: incomeResult?.data, balanceSheet: balanceResult?.data, cashFlow: cashFlowResult?.data, ratios: ratiosResult?.data, analyst: analystResult?.data, source: fundamentalsResult.meta.provider });
      const summaryColumns: SummaryMetric[][] = [[
        { label: "Annual Dividend", value: fundamentals.dividendRate === null ? "Dato non disponibile" : `${fundamentals.dividendRate.toFixed(2)} ${quote.currency}` },
        { label: "Dividend Yield", value: numberText(fundamentals.dividendYield === null ? null : fundamentals.dividendYield * 100, "%") },
        { label: "Enterprise Value", value: compact(fundamentals.enterpriseValue, quote.currency) },
      ], [
        { label: "Market cap", value: compact(fundamentals.marketCap, quote.currency) },
        { label: "EPS (TTM)", value: numberText(fundamentals.trailingEps) },
        { label: "P/E (TTM)", value: numberText(fundamentals.trailingPe) },
        { label: "Last Price", value: `${quote.price.toFixed(2)} ${quote.currency}` },
      ]];
      const revenueB = fundamentals.revenue === null ? null : fundamentals.revenue / 1e9;
      const cashFlowB = fundamentals.freeCashflow === null ? null : fundamentals.freeCashflow / 1e9;
      const incomeStatements = analysis.inputs.income;
      const cashStatements = analysis.inputs.cashFlow;
      const financials: FinancialPoint[] = [...incomeStatements].reverse().map((statement) => {
        const revenue = statementValue(statement, ["revenue", "totalRevenue"]);
        const income = statementValue(statement, ["netIncome", "netIncomeCommonStockholders"]);
        const matchingCash = cashStatements.find((item) => item.fiscalDate === statement.fiscalDate);
        const cashFlow = statementValue(matchingCash, ["freeCashFlow"]);
        return { year: statement.fiscalDate.slice(0, 4), sales: revenue === null ? null : revenue / 1e9, income: income === null ? null : income / 1e9, cashFlow: cashFlow === null ? null : cashFlow / 1e9, roe: null, debt: null, margin: revenue && income !== null ? income / revenue * 100 : null };
      });
      if (!financials.length && (revenueB !== null || cashFlowB !== null)) financials.push({ year: "TTM", sales: revenueB, income: null, cashFlow: cashFlowB, roe: fundamentals.returnOnEquity === null ? null : fundamentals.returnOnEquity * 100, debt: fundamentals.debtToEquity, margin: fundamentals.profitMargins === null ? null : fundamentals.profitMargins * 100 });
      const providerLabel = fundamentalsResult.meta.provider === "fmp" ? "FMP" : "Yahoo Finance";
      const statementDefinitions = [
        ["Revenue", ["revenue", "totalRevenue"]], ["Cost of revenue", ["costOfRevenue"]], ["Gross profit", ["grossProfit"]], ["Operating income", ["operatingIncome"]], ["Net income", ["netIncome", "netIncomeCommonStockholders"]], ["EPS diluted", ["epsDiluted", "eps"]],
      ] as const;
      const statementRows = statementDefinitions.map(([label, fields]) => ({ label, values: incomeStatements.map((statement) => { const value = statementValue(statement, fields); return value === null ? null : label.includes("EPS") ? value : value / 1e9; }) })).filter((row) => row.values.some((value) => value !== null));
      const ratioMetrics = [
        { label: "Revenue growth YoY", value: analysis.metrics.revenueGrowthYoY, percent: true },
        { label: "Net margin", value: analysis.metrics.netMargin, percent: true },
        { label: "Return on equity", value: analysis.metrics.returnOnEquity, percent: true },
        { label: "Debt / equity", value: analysis.metrics.debtToEquity, percent: false },
        { label: "Free cash flow margin", value: analysis.metrics.freeCashFlowMargin, percent: true },
        { label: "P/E", value: analysis.metrics.trailingPe, percent: false },
      ].filter((metric) => metric.value !== null);
      return {
        summaryColumns,
        financials,
        fairValues: [], averageFairValue: 0, fairValueUpsidePercent: 0,
        scoreSeries: analysis.confidence === "INSUFFICIENT" ? [] : [
          ["Growth", analysis.growthScore], ["Profitability", analysis.profitabilityScore], ["Balance sheet", analysis.balanceSheetScore], ["Cash flow", analysis.cashFlowScore], ["Valuation", analysis.valuationScore], ["Quality", analysis.qualityScore],
        ].flatMap(([label, value]) => typeof value === "number" ? [{ label: String(label), value }] : []), solidityScore: analysis.fundamentalScore ?? 0,
        sharesSeries: fundamentals.sharesOutstanding === null ? [] : [{ label: "TTM", value: fundamentals.sharesOutstanding / 1e9 }],
        valueSignals: analysis.confidence === "INSUFFICIENT" ? [] : [{ label: "Data completeness", value: `${analysis.dataCompleteness.toFixed(0)}%` }, { label: "Confidence", value: analysis.confidence }, ...analysis.reasons.slice(0, 1).map((reason) => ({ label: "Latest observation", value: reason }))], products: [], revenueByYear: [],
        ratios: ratioMetrics.map((metric) => ({ label: metric.label, value: metric.percent ? numberText((metric.value as number) * 100, "%") : numberText(metric.value), comparison: `${providerLabel} · ${analysis.modelVersion}` })),
        statementPeriods: statementRows.length ? incomeStatements.map((statement) => statement.fiscalDate.slice(0, 4)) : [],
        statementRows,
        transcripts: [],
        source: fundamentalsResult.meta.provider,
        unavailableSections: ["Fair-value models", "Solidity scores", "Revenue by product", "Historical transcripts"],
      };
    });
  }

  async getPoliticalActivity(ref: InstrumentRef) {
    const symbol = refSymbol(ref);
    return this.fallback<PoliticalData>("political", symbol, async () => {
      const [chart, senate, house] = await Promise.all([
        financialProviderRouter.chart(symbol, "5Y"),
        financialProviderRouter.senateTrades(symbol).catch(() => null),
        financialProviderRouter.houseTrades(symbol).catch(() => null),
      ]);
      const disclosures = [...(senate?.data ?? []), ...(house?.data ?? [])].sort((a, b) => (b.disclosureDate ?? b.transactionDate).localeCompare(a.disclosureDate ?? a.transactionDate));
      const markers = new Map<string, { buy: number; sell: number }>();
      for (const item of disclosures) {
        const marker = markers.get(item.transactionDate) ?? { buy: 0, sell: 0 };
        if (item.transactionType === "PURCHASE") marker.buy += 1;
        if (item.transactionType === "SALE") marker.sell += 1;
        markers.set(item.transactionDate, marker);
      }
      const chartSeries = toTimeSeries(chart.data.points).map((point) => {
        const marker = markers.get(point.label.slice(0, 10));
        return { ...point, buy: marker?.buy, sell: marker?.sell };
      });
      const delayDays = (transactionDate: string, disclosureDate: string | null) => disclosureDate ? Math.max(0, Math.round((new Date(disclosureDate).getTime() - new Date(transactionDate).getTime()) / 86_400_000)) : null;
      return {
        chartSeries,
        trades: disclosures.map((item) => ({ id: item.id, name: item.politician, role: item.chamber === "SENATE" ? "Senator" : "Representative", party: item.party ?? undefined, region: item.chamber, type: item.transactionType === "PURCHASE" ? "BUY" as const : item.transactionType.startsWith("SALE") ? "SELL" as const : item.transactionType === "EXCHANGE" ? "EXCHANGE" as const : "OTHER" as const, published: item.disclosureDate ?? "Dato non disponibile", traded: item.transactionDate, amount: item.amountRange ?? "Dato non disponibile", amountLevel: 1, asset: item.asset, ownership: item.ownership, disclosureDelayDays: delayDays(item.transactionDate, item.disclosureDate), capitalGains: item.capitalGains, sourceUrl: item.sourceUrl })),
        source: "fmp" as const,
        fetchedAt: senate?.meta.fetchedAt ?? house?.meta.fetchedAt ?? chart.meta.fetchedAt,
      };
    }, async () => ({ chartSeries: [], trades: [], source: "unavailable" as const }));
  }

  async getNews(ref: InstrumentRef) {
    const symbol = refSymbol(ref);
    return this.fallback<NewsData>("news", symbol, async () => {
      const result = await financialProviderRouter.news(symbol);
      const articles = result.data;
      return {
        recaps: [],
        articles: articles.map((item, index) => ({ id: index + 1, title: item.title, source: item.publisher, date: new Date(item.publishedAt).toLocaleDateString("en-GB"), url: item.url })),
        source: result.meta.provider,
      };
    }, async () => ({ recaps: [], articles: [], source: "unavailable" as const }));
  }

  async getDashboardData(): Promise<DashboardData> {
    return this.fallback<DashboardData>("dashboard", undefined, async () => {
      return (await providerCached("presentation:dashboard:v1", { freshSeconds: 30, staleSeconds: 300 }, async () => {
        const [watchlist, spotlight, chart, pulseQuotes] = await Promise.all([
          this.getWatchlist(), this.getInstrument(DEFAULT_REF), financialProviderRouter.chart(DEFAULT_SYMBOL, "1Y"), financialProviderRouter.quotes(["^GSPC", "^NDX", "^TNX", "^VIX"]),
        ]);
        const data: DashboardData = {
          greetingName: "",
          pulse: pulseQuotes.data.map((item) => ({ name: item.name, value: item.price.toLocaleString("en-US", { maximumFractionDigits: 2 }), change: `${item.changePercent >= 0 ? "+" : ""}${item.changePercent.toFixed(2)}%` })),
          watchlist,
          spotlight,
          spotlightSeries: toTimeSeries(chart.data.points),
          briefTitle: "Narrative automatica non disponibile",
          briefBody: "Automated narrative is currently unavailable while Friday AI is disabled.",
          portfolioValue: null,
          monthlyPortfolioChange: null,
          signalSummary: "Dato non disponibile",
          constructivePercent: null,
          upcomingEvents: null,
          source: chart.meta.provider,
        };
        return providerResult(chart.meta.provider, data, { sourceTimestamp: chart.meta.sourceTimestamp, freshness: chart.meta.freshness, freshnessType: chart.meta.freshnessType, quality: chart.meta.quality });
      })).data;
    });
  }

  async getCalendarData() { return { monthLabel: "Dato non disponibile", days: [], selectedEventTitle: "Dato non disponibile", selectedEventDescription: "Use the live market calendar." }; }
  async getPortfolioData() { return { positions: [], totalReturn: 0, dayChangePercent: 0 }; }
}
