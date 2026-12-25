import type { LedgerTransactionType } from "./ledger";

/**
 * Parser for the official Trade Republic transaction CSV export.
 * No credentials are involved: the user exports the file from the
 * Trade Republic app and uploads it to Friday.
 *
 * Official columns (2025 export):
 * datetime,date,account_type,category,type,asset_class,name,symbol,
 * shares,price,amount,fee,tax,currency,original_amount,
 * original_currency,fx_rate,description,transaction_id,...
 * The parser is tolerant: semicolon delimiters, decimal commas and
 * common header aliases are accepted too.
 */

export type TradeRepublicActivityKind =
  | "BUY" | "SELL" | "DIVIDEND" | "INTEREST" | "TRANSFER_IN" | "TRANSFER_OUT"
  | "CARD" | "FEE" | "TAX" | "SPLIT" | "OTHER";

export interface TradeRepublicRow {
  externalId: string;
  type: LedgerTransactionType;
  kind: TradeRepublicActivityKind;
  executedAt: string;
  symbol: string | null;
  name: string | null;
  assetClass: string | null;
  quantity: number | null;
  price: number | null;
  fees: number;
  fee: number;
  tax: number;
  currency: string;
  amount: number | null;
  /** Structured, non-sensitive metadata only — never the raw description. */
  notes: string | null;
  underlying: string | null;
  direction: "LONG" | "SHORT" | null;
  factor: number | null;
}

export interface TradeRepublicParseResult {
  rows: TradeRepublicRow[];
  skipped: { line: number; reason: string }[];
  totalLines: number;
}

const MAX_ROWS = 5_000;

// Client-safe stable fingerprint (FNV-1a, two seeds) so the same parser
// powers the browser CSV preview and the server import identically.
function stableFingerprint(value: string): string {
  const hash = (seed: number) => { let h = seed; for (let i = 0; i < value.length; i += 1) { h ^= value.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); };
  return hash(0x811c9dc5) + hash(0x01000193) + hash(0x85ebca6b) + hash(0xc2b2ae35);
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') { current += '"'; i += 1; } else quoted = false;
      } else current += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) { cells.push(current); current = ""; }
    else current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function parseNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  let value = raw.replace(/\s/g, "").replace(/[€$£]/g, "");
  if (!value || value === "-") return null;
  // Decimal comma (1.234,56 or 1234,56) vs decimal point (1,234.56 or 1234.56)
  if (value.includes(",") && value.includes(".")) {
    value = value.lastIndexOf(",") > value.lastIndexOf(".")
      ? value.replace(/\./g, "").replace(",", ".")
      : value.replace(/,/g, "");
  } else if (value.includes(",")) {
    value = value.replace(",", ".");
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  // ISO datetime / date from the official export
  const iso = new Date(value);
  if (!Number.isNaN(iso.getTime()) && /^\d{4}-\d{2}-\d{2}/.test(value)) return iso.toISOString();
  // DD.MM.YYYY or DD/MM/YYYY (older/localised exports), optional time
  const match = value.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (match) {
    const [, day, month, year, hour = "12", minute = "0", second = "0"] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)));
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return null;
}

function mapKind(rawType: string, category: string, amount: number | null): TradeRepublicActivityKind | null {
  const type = rawType.toUpperCase();
  const cat = category.toUpperCase();
  if (type.includes("BUY") || type.includes("SAVINGS_PLAN") || type.includes("PURCHASE")) return "BUY";
  if (type.includes("SELL") || type.includes("SALE")) return "SELL";
  if (type.includes("DIVIDEND")) return "DIVIDEND";
  if (type.includes("SPLIT")) return "SPLIT";
  if (type.includes("INTEREST")) return "INTEREST";
  if (type.includes("CARD")) return "CARD";
  if (type.includes("TAX")) return "TAX";
  if (type.includes("FEE")) return "FEE";
  // Outbound first: "TRANSFER_INSTANT_…" contains "TRANSFER_IN" as a prefix.
  if (type.includes("WITHDRAW") || type.includes("OUTBOUND") || type.includes("TRANSFER_OUT") || type.includes("PAYMENT")) return "TRANSFER_OUT";
  if (type.includes("DEPOSIT") || type.includes("INBOUND") || type === "TRANSFER_IN" || type.startsWith("TRANSFER_IN_") || type.includes("CREDIT")) return "TRANSFER_IN";
  if (type.includes("TRANSFER")) return amount !== null && amount < 0 ? "TRANSFER_OUT" : "TRANSFER_IN";
  if (cat.includes("CASH") && amount !== null) return amount >= 0 ? "TRANSFER_IN" : "TRANSFER_OUT";
  return null;
}

const LEDGER_TYPE: Record<TradeRepublicActivityKind, LedgerTransactionType> = {
  BUY: "BUY", SELL: "SELL", DIVIDEND: "DIVIDEND", SPLIT: "SPLIT",
  INTEREST: "DEPOSIT", TRANSFER_IN: "DEPOSIT",
  TRANSFER_OUT: "WITHDRAWAL", CARD: "WITHDRAWAL",
  FEE: "FEE", TAX: "FEE", OTHER: "FEE",
};

function derivativeMeta(name: string | null, description: string | undefined, assetClass: string | null) {
  if ((assetClass ?? "").toUpperCase() !== "DERIVATIVE") return { underlying: null, direction: null, factor: null };
  const label = name ?? "";
  const direction = /\bshort\b/i.test(label) ? "SHORT" as const : /\blong\b/i.test(label) ? "LONG" as const : null;
  const factorMatch = label.match(/(-?\d+(?:[.,]\d+)?)\s*$/);
  const factor = factorMatch ? Math.abs(Number(factorMatch[1].replace(",", "."))) : null;
  const underlyingMatch = (description ?? "").match(/Optionsschein auf\s+(.+?)(?:,\s*quantity|$)/i);
  const underlying = underlyingMatch ? underlyingMatch[1].trim().replace(/\s+/g, " ").slice(0, 80) : null;
  return { underlying, direction, factor };
}

const HEADER_ALIASES: Record<string, string[]> = {
  datetime: ["datetime", "date_time", "timestamp", "executed_at", "execution_date"],
  date: ["date", "booking_date", "value_date", "data"],
  category: ["category", "categoria"],
  type: ["type", "transaction_type", "tipo", "kind"],
  assetClass: ["asset_class", "asset_type"],
  name: ["name", "instrument", "description_name", "nome"],
  symbol: ["symbol", "isin", "ticker", "instrument_id"],
  shares: ["shares", "quantity", "units", "quantita", "quantità"],
  price: ["price", "share_price", "prezzo"],
  amount: ["amount", "total", "importo", "net_amount"],
  fee: ["fee", "fees", "commission", "commissione"],
  tax: ["tax", "taxes", "imposta"],
  currency: ["currency", "valuta"],
  description: ["description", "note", "notes", "descrizione"],
  transactionId: ["transaction_id", "id", "external_id"],
};

export function parseTradeRepublicCsv(csv: string): TradeRepublicParseResult {
  const text = csv.replace(/^\uFEFF/, "");
  const lines = text.split(/\r\n|\n|\r/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) throw new Error("CSV vuoto o senza righe di transazioni");
  const delimiter = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map((header) => header.toLowerCase().replace(/\s+/g, "_"));
  const column = (key: string) => {
    const aliases = HEADER_ALIASES[key] ?? [key];
    const index = headers.findIndex((header) => aliases.includes(header));
    return index >= 0 ? index : -1;
  };
  const index = Object.fromEntries(Object.keys(HEADER_ALIASES).map((key) => [key, column(key)]));
  if (index.type < 0 || (index.datetime < 0 && index.date < 0)) {
    throw new Error("Intestazioni non riconosciute: esporta il CSV ufficiale delle transazioni da Trade Republic");
  }
  if (lines.length - 1 > MAX_ROWS) throw new Error(`Massimo ${MAX_ROWS} transazioni per import`);

  const rows: TradeRepublicRow[] = [];
  const skipped: TradeRepublicParseResult["skipped"] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const get = (key: string) => (index[key] >= 0 ? cells[index[key]] : undefined);
    const amount = parseNumber(get("amount"));
    const kind = mapKind(get("type") ?? "", get("category") ?? "", amount);
    if (!kind) { skipped.push({ line: i + 1, reason: `Tipo non supportato: ${get("type") ?? "?"}` }); continue; }
    const executedAt = parseDate(get("datetime")) ?? parseDate(get("date"));
    if (!executedAt) { skipped.push({ line: i + 1, reason: "Data non valida" }); continue; }

    const shares = parseNumber(get("shares"));
    const rawPrice = parseNumber(get("price"));
    const fee = Math.abs(parseNumber(get("fee")) ?? 0);
    const tax = Math.abs(parseNumber(get("tax")) ?? 0);
    const fees = fee + tax;
    const type = LEDGER_TYPE[kind];
    const symbol = (get("symbol") ?? "").trim().toUpperCase() || null;
    const name = (get("name") ?? "").trim() || null;
    const currency = ((get("currency") ?? "EUR").trim().toUpperCase() || "EUR").slice(0, 3);

    let quantity: number | null = shares === null ? null : Math.abs(shares);
    let price: number | null = rawPrice === null ? null : Math.abs(rawPrice);

    if ((type === "BUY" || type === "SELL")) {
      if (!symbol) { skipped.push({ line: i + 1, reason: "Acquisto/vendita senza simbolo o ISIN" }); continue; }
      if (!quantity) { skipped.push({ line: i + 1, reason: "Acquisto/vendita senza quantità" }); continue; }
      if (price === null && amount !== null) price = Math.abs(amount) / quantity;
      if (price === null) { skipped.push({ line: i + 1, reason: "Acquisto/vendita senza prezzo" }); continue; }
    } else if (type === "DIVIDEND") {
      if (!symbol) { skipped.push({ line: i + 1, reason: "Dividendo senza simbolo o ISIN" }); continue; }
      // Ledger dividend = quantity * price - fees; normalise to the cash received.
      if (!quantity || price === null) {
        quantity = 1;
        price = amount === null ? 0 : Math.abs(amount) + fees;
      }
    } else if (type === "DEPOSIT" || type === "WITHDRAWAL" || type === "FEE") {
      quantity = amount === null ? null : Math.abs(amount);
      price = null;
    }

    const transactionId = (get("transactionId") ?? "").trim();
    const fingerprint = transactionId || stableFingerprint([executedAt, type, symbol ?? "", quantity ?? "", price ?? "", amount ?? "", name ?? ""].join("|"));

    const assetClass = (get("assetClass") ?? "").trim().toUpperCase() || null;
    const meta = derivativeMeta(name, get("description"), assetClass);
    const isCash = kind !== "BUY" && kind !== "SELL" && kind !== "DIVIDEND" && kind !== "SPLIT";
    // Cash descriptions / counterparty names are personal data: never persisted.
    const notes = ["TR", `kind=${kind}`, assetClass ? `class=${assetClass}` : null,
      meta.underlying ? `underlying=${meta.underlying}` : null,
      meta.direction ? `direction=${meta.direction}` : null,
      meta.factor ? `factor=${meta.factor}` : null,
      tax ? `tax=${tax}` : null, amount !== null ? `amount=${amount}` : null,
    ].filter(Boolean).join("|");
    rows.push({
      externalId: `tr:${fingerprint}`.slice(0, 180),
      type, kind, executedAt,
      symbol: isCash ? null : symbol,
      name: isCash ? null : name,
      assetClass, quantity, price, fees, fee, tax, currency, amount, notes,
      underlying: meta.underlying, direction: meta.direction, factor: meta.factor,
    });
  }

  return { rows, skipped, totalLines: lines.length - 1 };
}
