import "server-only";

import { and, asc, count, eq, inArray, like } from "drizzle-orm";
import { getDatabase, instruments, portfolioPositions, portfolioTransactions, portfolios, users } from "@/db";
import { getServerEnvironment } from "@/schemas/env";
import { calculateLedger } from "@/engines/portfolio";
import { AppError } from "@/lib/server/app-error";
import { withServerTimeout } from "@/lib/server/promise-timeout";
import { financialProviderRouter } from "@/providers";
import type { AccountPortfolio, PortfolioActivityKind } from "@/types";
import { ensureInstrument } from "./instrument-repository";

function parseMeta(notes: string | null): Record<string, string> {
  const meta: Record<string, string> = {};
  if (!notes?.startsWith("TR|")) return meta;
  for (const part of notes.split("|").slice(1)) { const eq = part.indexOf("="); if (eq > 0) meta[part.slice(0, eq)] = part.slice(eq + 1); }
  return meta;
}
const ACTIVITY_KINDS = new Set(["BUY","SELL","DIVIDEND","INTEREST","TRANSFER_IN","TRANSFER_OUT","CARD","FEE","TAX","SPLIT","OTHER"]);
function activityKind(type: string, meta: Record<string, string>): PortfolioActivityKind {
  const kind = (meta.kind ?? "").toUpperCase();
  if (ACTIVITY_KINDS.has(kind)) return kind as PortfolioActivityKind;
  if (type === "DEPOSIT") return "TRANSFER_IN";
  if (type === "WITHDRAWAL") return "TRANSFER_OUT";
  return ACTIVITY_KINDS.has(type) ? (type as PortfolioActivityKind) : "OTHER";
}

async function ownedPortfolio(userId: string, id: string) {
  const [record] = await getDatabase().select().from(portfolios).where(and(eq(portfolios.id, id), eq(portfolios.userId, userId))).limit(1);
  if (!record) throw new AppError("NOT_FOUND", "Portafoglio non trovato", 404);
  return record;
}


// Luca's initial Trade Republic positions from screenshots 2026-12-22.
// Seeded once, only for the configured owner/admin account, when it has no
// positions yet. Snapshot value (EUR) is kept in notes as fallback valuation
// for leveraged certificates that have no live quote symbol.
const OWNER_INITIAL_POSITIONS = [
  { symbol: "SIVE", name: "Sivers Semiconductors", quantity: 125.202636, averagePrice: 2.40, snapshotValue: 152.37 },
  { symbol: "BRK-B-SHORT-2X", name: "Berkshire Hathaway (B) Short Leva -2", quantity: 9, averagePrice: 11.96, snapshotValue: 104.94 },
  { symbol: "NOW-LONG-2X", name: "ServiceNow Long Leva 2", quantity: 45, averagePrice: 2.26, snapshotValue: 80.28 },
  { symbol: "GOOGL-LONG-2X", name: "Alphabet (A) Long Leva 2", quantity: 4, averagePrice: 25.53, snapshotValue: 75.84 },
  { symbol: "NBIS-LONG-2X", name: "Nebius Group (A) Long Leva 2", quantity: 28, averagePrice: 5.76, snapshotValue: 73.70 },
  { symbol: "SNDK-LONG-2X", name: "SanDisk Long Leva 2", quantity: 14, averagePrice: 7.67, snapshotValue: 68.60 },
] as const;

async function ensureOwnerInitialPortfolio(userId: string) {
  const database = getDatabase();
  const [user] = await database.select({ email: users.email, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  const ownerEmail = getServerEnvironment().KAIRO_BOOTSTRAP_ADMIN_EMAIL;
  if (!user || (user.role !== "ADMIN" && (!ownerEmail || user.email.trim().toLowerCase() !== ownerEmail))) return;
  const records = await database.select().from(portfolios).where(eq(portfolios.userId, userId)).orderBy(asc(portfolios.createdAt));
  if (records.length) {
    const anyTx = await database.select({ id: portfolioTransactions.id }).from(portfolioTransactions)
      .where(inArray(portfolioTransactions.portfolioId, records.map((r) => r.id))).limit(1);
    if (anyTx.length) return;
    const existing = await database.select({ id: portfolioPositions.portfolioId }).from(portfolioPositions).where(inArray(portfolioPositions.portfolioId, records.map((r) => r.id))).limit(1);
    if (existing.length) return;
  }
  const portfolio = records.find((r) => r.name === "Trade Republic") ?? records[0]
    ?? (await database.insert(portfolios).values({ userId, name: "Trade Republic", baseCurrency: "EUR" }).returning())[0];
  for (const position of OWNER_INITIAL_POSITIONS) {
    const instrument = await ensureInstrument({ symbol: position.symbol, name: position.name, type: "EQUITY", currency: "EUR" });
    await database.insert(portfolioTransactions).values({
      portfolioId: portfolio.id, instrumentId: instrument.id, type: "BUY",
      executedAt: new Date("2026-12-22T13:35:00.000Z"),
      quantity: String(position.quantity), price: String(position.averagePrice), fees: "0", currency: "EUR",
      externalId: `snapshot-20261222-${position.symbol.toLowerCase()}`,
      notes: `Trade Republic snapshot 2026-12-22 · snapshotPrice=${position.snapshotValue / position.quantity}`,
    }).onConflictDoNothing({ target: [portfolioTransactions.portfolioId, portfolioTransactions.externalId] });
  }
  await rebuildPositions(portfolio.id);
}

export async function listPortfolios(userId: string, options: { enrich?: boolean } = {}): Promise<AccountPortfolio[]> {
  await ensureOwnerInitialPortfolio(userId).catch(() => undefined);
  const database = getDatabase();
  const records = await database.select().from(portfolios).where(eq(portfolios.userId, userId)).orderBy(asc(portfolios.createdAt));
  if (!records.length) return [];
  const rows = await database.select({ portfolioId: portfolioPositions.portfolioId, instrumentId: portfolioPositions.instrumentId, quantity: portfolioPositions.quantity, averagePrice: portfolioPositions.averagePrice, realizedPnl: portfolioPositions.realizedPnl, symbol: instruments.canonicalSymbol, name: instruments.name, currency: instruments.currency, instrumentType: instruments.type }).from(portfolioPositions).innerJoin(instruments, eq(portfolioPositions.instrumentId, instruments.id)).where(inArray(portfolioPositions.portfolioId, records.map((record) => record.id)));
  const txRows = await database.select({ id: portfolioTransactions.id, portfolioId: portfolioTransactions.portfolioId, instrumentId: portfolioTransactions.instrumentId, type: portfolioTransactions.type, executedAt: portfolioTransactions.executedAt, quantity: portfolioTransactions.quantity, price: portfolioTransactions.price, fees: portfolioTransactions.fees, currency: portfolioTransactions.currency, notes: portfolioTransactions.notes, symbol: instruments.canonicalSymbol, name: instruments.name })
    .from(portfolioTransactions).leftJoin(instruments, eq(portfolioTransactions.instrumentId, instruments.id))
    .where(inArray(portfolioTransactions.portfolioId, records.map((record) => record.id)))
    .orderBy(asc(portfolioTransactions.executedAt));
  const snapshotPrice = new Map<string, number>();
  for (const tx of txRows) { const match = tx.notes?.match(/snapshotPrice=([0-9.]+)/); if (tx.instrumentId && match) snapshotPrice.set(tx.instrumentId, Number(match[1])); }
  const symbols = [...new Set(rows.map((row) => row.symbol))];
  const quoteResult = symbols.length && options.enrich !== false
    ? await withServerTimeout(financialProviderRouter.quotes(symbols), 2_000, "Portfolio quotes exceeded the interactive budget").catch(() => null)
    : null;
  const quotes = new Map((quoteResult?.data ?? []).map((quote) => [quote.symbol, quote]));
  const groupOf = (symbol: string, name: string, type: string | null) => {
    if (/LONG|SHORT|LEVA|LEVERAGED|KNOCK|WARRANT|CERTIFICAT/i.test(`${symbol} ${name}`)) return "DERIVATIVE" as const;
    if (type === "ETF" || type === "FUND") return "ETF" as const;
    if (type === "CRYPTO") return "CRYPTO" as const;
    if (type === "EQUITY") return "STOCK" as const;
    return "OTHER" as const;
  };
  return records.map((record) => {
    const matchingAll = rows.filter((row) => row.portfolioId === record.id);
    const matching = matchingAll.filter((row) => Number(row.quantity) !== 0);
    const raw = matching.map((row) => {
      const quote = quotes.get(row.symbol); const quantity = Number(row.quantity); const averagePrice = Number(row.averagePrice); const realizedPnl = Number(row.realizedPnl);
      const snapshot = snapshotPrice.get(row.instrumentId) ?? null;
      const currentPrice = quote?.price ?? snapshot;
      const costBasis = quantity * averagePrice;
      // No live/snapshot quote: value at cost and declare it partial,
      // never zero and never a fake current price.
      const marketValue = currentPrice === null ? costBasis : currentPrice * quantity;
      const unrealizedPnl = currentPrice === null ? null : (currentPrice - averagePrice) * quantity;
      return { instrumentId: row.instrumentId, symbol: row.symbol, name: row.name, quantity, averagePrice, realizedPnl, currentPrice, currency: row.currency, marketValue, unrealizedPnl, allocation: null as number | null, lastUpdated: quote?.asOf ?? null, provider: quote ? quoteResult?.meta.provider ?? null : null, costBasis, unrealizedPnlPercent: unrealizedPnl === null || costBasis === 0 ? null : unrealizedPnl / Math.abs(costBasis) * 100, group: groupOf(row.symbol, row.name, row.instrumentType), priceSource: quote ? "live" as const : snapshot !== null ? "snapshot" as const : null };
    }).sort((a, b) => Math.abs(b.marketValue ?? b.costBasis) - Math.abs(a.marketValue ?? a.costBasis));
    const valued = raw.filter((position) => position.priceSource !== null);
    const gross = raw.reduce((sum, position) => sum + Math.abs(position.marketValue ?? 0), 0);
    const positions = raw.map((position) => ({ ...position, allocation: gross === 0 ? null : Math.abs(position.marketValue ?? 0) / gross * 100 }));
    const currencies = [...new Set(positions.map((position) => position.currency).filter(Boolean))];
    const warnings: string[] = [];
    if (currencies.some((currency) => currency !== record.baseCurrency)) warnings.push("Valori in valute diverse non convertiti nella valuta base.");
    if (positions.some((position) => position.currentPrice === null)) warnings.push("Alcune quotazioni non sono disponibili; i totali sono parziali.");
    if (positions.some((position) => position.priceSource === "snapshot")) warnings.push("Derivati senza quotazione live: valore dallo snapshot Trade Republic del 22/12/2026, aggiorna con il CSV ufficiale.");
    const valuationPartial = positions.length > 0 && valued.length < positions.length;
    const concentration = valued.length ? positions.reduce((maximum, position) => Math.max(maximum, position.allocation ?? 0), 0) : null;
    if (concentration !== null && concentration > 35) warnings.push("Concentrazione elevata: una posizione supera il 35% del valore lordo.");
    const totalMarketValue = positions.reduce((sum, position) => sum + (position.marketValue ?? 0), 0);
    const unrealizedPnl = valued.length ? valued.reduce((sum, position) => sum + (position.unrealizedPnl ?? 0), 0) : null;
    const totalCostBasis = positions.reduce((sum, position) => sum + position.costBasis, 0);
    // Cash reconciled from the ledger; shown only when real cash movements
    // exist (seeded snapshot buys alone would fake a negative balance).
    const myTx = txRows.filter((tx) => tx.portfolioId === record.id);
    const hasCashMovements = myTx.some((tx) => tx.type === "DEPOSIT" || tx.type === "WITHDRAWAL");
    let cashBalance = 0;
    const totals = { fees: 0, taxes: 0, interest: 0, dividends: 0, deposits: 0, withdrawals: 0 };
    const transactions = myTx.map((tx) => {
      const meta = parseMeta(tx.notes);
      const kind = activityKind(tx.type, meta);
      const tax = meta.tax ? Number(meta.tax) : 0;
      totals.taxes += tax; totals.fees += Math.max(0, Number(tx.fees) - tax);
      const quantity = tx.quantity === null ? null : Number(tx.quantity);
      const price = tx.price === null ? null : Number(tx.price);
      const fees = Number(tx.fees);
      let amount: number | null = null;
      if (tx.type === "BUY" && quantity !== null && price !== null) amount = -(quantity * price + fees);
      else if (tx.type === "SELL" && quantity !== null && price !== null) amount = quantity * price - fees;
      else if (tx.type === "DIVIDEND" && quantity !== null && price !== null) amount = quantity * price - fees;
      else if (tx.type === "DEPOSIT") amount = quantity ?? price;
      else if (tx.type === "WITHDRAWAL") amount = quantity === null && price === null ? null : -Math.abs(quantity ?? price ?? 0);
      else if (tx.type === "FEE") amount = -Math.abs(fees || quantity || price || 0);
      if (meta.amount !== undefined) amount = Number(meta.amount) - fees;
      if (amount !== null) cashBalance += amount;
      if (kind === "INTEREST" && amount !== null) totals.interest += amount;
      else if (kind === "DIVIDEND" && amount !== null) totals.dividends += amount;
      else if (kind === "TRANSFER_IN" && amount !== null) totals.deposits += amount;
      else if ((kind === "TRANSFER_OUT" || kind === "CARD") && amount !== null) totals.withdrawals += -amount;
      const isCashKind = kind !== "BUY" && kind !== "SELL" && kind !== "DIVIDEND" && kind !== "SPLIT";
      return { id: tx.id, type: tx.type, kind, executedAt: tx.executedAt.toISOString(), symbol: isCashKind ? null : tx.symbol, name: isCashKind ? null : tx.name, quantity, price, fees, currency: tx.currency, amount, notes: tx.notes?.startsWith("TR|") || isCashKind ? null : tx.notes };
    });
    const cash = hasCashMovements ? cashBalance : null;
    const totalValue = totalMarketValue === null ? null : totalMarketValue + (cash ?? 0);
    // Performance series: cumulative net invested at each movement, closing
    // on today's reconciled total value. Honest ledger line, no invented history.
    const series: { label: string; value: number }[] = [];
    let invested = 0;
    for (const tx of transactions) {
      if (tx.type === "BUY" && tx.amount !== null) invested += -tx.amount;
      else if (tx.type === "SELL" && tx.amount !== null) invested -= tx.amount;
      else continue;
      series.push({ label: tx.executedAt.slice(0, 10), value: Math.round(invested * 100) / 100 });
    }
    if (totalValue !== null && series.length) series.push({ label: new Date().toISOString().slice(0, 10), value: Math.round(totalValue * 100) / 100 });
    return { id: record.id, name: record.name, baseCurrency: record.baseCurrency, positions, totalMarketValue, realizedPnl: matchingAll.reduce((sum, row) => sum + Number(row.realizedPnl), 0), unrealizedPnl, concentration, valuationPartial, valuedPositions: valued.length, warnings, cash, totalCostBasis, totalValue, unrealizedPnlPercent: unrealizedPnl === null || totalCostBasis === 0 ? null : unrealizedPnl / Math.abs(totalCostBasis) * 100, transactions: [...transactions].reverse().slice(0, 100), totals, series };
  });
}

export async function createPortfolio(userId: string, input: { name: string; baseCurrency: string }) { const database = getDatabase(); const [{ value }] = await database.select({ value: count() }).from(portfolios).where(eq(portfolios.userId, userId)); if (value >= 25) throw new AppError("BAD_REQUEST", "Limite di 25 portafogli raggiunto", 400); const [created] = await database.insert(portfolios).values({ userId, ...input }).returning(); return created; }
export async function updatePortfolio(userId: string, id: string, input: { name?: string; baseCurrency?: string }) { await ownedPortfolio(userId, id); const [updated] = await getDatabase().update(portfolios).set({ ...input, updatedAt: new Date() }).where(and(eq(portfolios.id, id), eq(portfolios.userId, userId))).returning(); return updated; }
export async function deletePortfolio(userId: string, id: string) { await ownedPortfolio(userId, id); await getDatabase().delete(portfolios).where(and(eq(portfolios.id, id), eq(portfolios.userId, userId))); }

async function rebuildPositions(portfolioId: string) {
  const database = getDatabase();
  const transactions = await database.select().from(portfolioTransactions).where(eq(portfolioTransactions.portfolioId, portfolioId)).orderBy(asc(portfolioTransactions.executedAt));
  const ledger = calculateLedger(transactions.map((transaction) => ({ instrumentId: transaction.instrumentId, type: transaction.type, executedAt: transaction.executedAt, quantity: transaction.quantity === null ? null : Number(transaction.quantity), price: transaction.price === null ? null : Number(transaction.price), fees: Number(transaction.fees) })));
  await database.transaction(async (transaction) => {
    await transaction.delete(portfolioPositions).where(eq(portfolioPositions.portfolioId, portfolioId));
    if (ledger.length) await transaction.insert(portfolioPositions).values(ledger.map((position) => ({ portfolioId, instrumentId: position.instrumentId, quantity: String(position.quantity), averagePrice: String(position.averagePrice), realizedPnl: String(position.realizedPnl), calculatedAt: new Date() })));
  });
}

export async function addPortfolioTransaction(userId: string, portfolioId: string, input: { type: "BUY" | "SELL" | "DEPOSIT" | "WITHDRAWAL" | "DIVIDEND" | "FEE" | "SPLIT"; symbol?: string | null; name?: string; instrumentType: "EQUITY" | "ETF" | "FUND" | "INDEX" | "CRYPTO" | "FOREX" | "COMMODITY"; executedAt: string; quantity?: number | null; price?: number | null; fees: number; currency: string; notes?: string | null }) {
  await ownedPortfolio(userId, portfolioId);
  const [{ value }] = await getDatabase().select({ value: count() }).from(portfolioTransactions).where(eq(portfolioTransactions.portfolioId, portfolioId)); if (value >= 5_000) throw new AppError("BAD_REQUEST", "Limite di 5.000 transazioni per portafoglio raggiunto", 400);
  const instrument = input.symbol ? await ensureInstrument({ symbol: input.symbol, name: input.name ?? input.symbol, type: input.instrumentType, currency: input.currency }) : null;
  const [created] = await getDatabase().insert(portfolioTransactions).values({ portfolioId, instrumentId: instrument?.id, type: input.type, executedAt: new Date(input.executedAt), quantity: input.quantity === null || input.quantity === undefined ? null : String(input.quantity), price: input.price === null || input.price === undefined ? null : String(input.price), fees: String(input.fees), currency: input.currency, notes: input.notes }).returning();
  await rebuildPositions(portfolioId);
  return created;
}

/**
 * Import the official Trade Republic transaction CSV.
 * Deduplication: every row carries externalId "tr:<transaction_id>"
 * (or a stable hash), backed by the unique index on
 * (portfolio_id, external_id), so re-importing the same file — or a
 * newer export overlapping the old one — only adds new movements:
 * openings, increases and exits update the ledger automatically.
 * No Trade Republic credentials are ever requested or stored.
 */
export async function importTradeRepublicCsv(userId: string, portfolioId: string, csv: string) {
  await ownedPortfolio(userId, portfolioId);
  const { parseTradeRepublicCsv } = await import("@/engines/portfolio/trade-republic-csv");
  let parsed;
  try {
    parsed = parseTradeRepublicCsv(csv);
  } catch (error) {
    throw new AppError("BAD_REQUEST", error instanceof Error ? error.message : "CSV non valido", 400);
  }
  const [{ value: existingCount }] = await getDatabase().select({ value: count() }).from(portfolioTransactions).where(eq(portfolioTransactions.portfolioId, portfolioId));
  if (existingCount + parsed.rows.length > 5_000) throw new AppError("BAD_REQUEST", "Limite di 5.000 transazioni per portafoglio raggiunto", 400);

  const instrumentBySymbol = new Map<string, string>();
  const typeFor = (assetClass: string | null) => {
    const value = (assetClass ?? "").toUpperCase();
    if (value.includes("ETF")) return "ETF" as const;
    if (value.includes("CRYPTO")) return "CRYPTO" as const;
    if (value.includes("FUND")) return "FUND" as const;
    return "EQUITY" as const;
  };
  const cleanUnderlying = (raw: string) => raw
    .replace(/\b(CL\.?\s*A|DL-?,?\s*0*1|DL\s*-\s*,01|NEW|INC\.?|CORP\.?|GROUP|TECHS|TECH\.|GRP|HOLDING)\b/gi, " ")
    .replace(/BERKSH\.?\s*H\.?\s*B/i, "Berkshire Hathaway")
    .replace(/SANDISK/i, "SanDisk").replace(/SERVICENOW/i, "ServiceNow")
    .replace(/MCDONALDS/i, "McDonald's").replace(/AMAZON\.COM/i, "Amazon")
    .replace(/\s+/g, " ").trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
  for (const row of parsed.rows) {
    if (!row.symbol || instrumentBySymbol.has(row.symbol)) continue;
    const derivativeName = row.underlying
      ? `${cleanUnderlying(row.underlying)} ${row.direction === "SHORT" ? "Short" : "Long"} Leva ${row.direction === "SHORT" ? "-" : ""}${row.factor ?? ""}`.trim()
      : null;
    const instrument = await ensureInstrument({ symbol: row.symbol, name: derivativeName ?? row.name ?? row.symbol, type: typeFor(row.assetClass), currency: row.currency });
    instrumentBySymbol.set(row.symbol, instrument.id);
  }

  let imported = 0;
  if (parsed.rows.length) {
    const inserted = await getDatabase().insert(portfolioTransactions).values(parsed.rows.map((row) => ({
      portfolioId,
      instrumentId: row.symbol ? instrumentBySymbol.get(row.symbol) : null,
      type: row.type,
      executedAt: new Date(row.executedAt),
      quantity: row.quantity === null ? null : String(row.quantity),
      price: row.price === null ? null : String(row.price),
      fees: String(row.fees),
      currency: row.currency,
      externalId: row.externalId,
      notes: row.notes,
    }))).onConflictDoNothing({ target: [portfolioTransactions.portfolioId, portfolioTransactions.externalId] }).returning({ id: portfolioTransactions.id });
    imported = inserted.length;
  }
  if (imported > 0) {
    await getDatabase().delete(portfolioTransactions).where(and(
      eq(portfolioTransactions.portfolioId, portfolioId),
      like(portfolioTransactions.externalId, "snapshot-20261222-%"),
    ));
    await rebuildPositions(portfolioId);
  }
  return {
    imported,
    duplicates: parsed.rows.length - imported,
    skipped: parsed.skipped.length,
    skippedReasons: parsed.skipped.slice(0, 10),
    totalLines: parsed.totalLines,
  };
}
