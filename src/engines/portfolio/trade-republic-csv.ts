import { createHash } from "node:crypto";
import type { LedgerTransactionType } from "./ledger";

/**
 * Parser for the official Trade Republic transaction CSV export.
 * No credentials are involved: the user exports the file from the
 * Trade Republic app and uploads it to Optimus.
 *
 * Official columns (2025 export):
 * datetime,date,account_type,category,type,asset_class,name,symbol,
 * shares,price,amount,fee,tax,currency,original_amount,
 * original_currency,fx_rate,description,transaction_id,...
 * The parser is tolerant: semicolon delimiters, decimal commas and
 * common header aliases are accepted too.
 */

export interface TradeRepublicRow {
  externalId: string;
  type: LedgerTransactionType;
  executedAt: string;
  symbol: string | null;
  name: string | null;
  assetClass: string | null;
  quantity: number | null;
  price: number | null;
  fees: number;
  currency: string;
  amount: number | null;
  notes: string | null;
}

export interface TradeRepublicParseResult {
  rows: TradeRepublicRow[];
  skipped: { line: number; reason: string }[];
  totalLines: number;
}

const MAX_ROWS = 5_000;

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

function mapType(rawType: string, category: string, amount: number | null): LedgerTransactionType | null {
  const type = rawType.toUpperCase();
  const cat = category.toUpperCase();
  if (type.includes("BUY") || type.includes("SAVINGS_PLAN") || type.includes("PURCHASE")) return "BUY";
  if (type.includes("SELL") || type.includes("SALE")) return "SELL";
  if (type.includes("DIVIDEND")) return "DIVIDEND";
  if (type.includes("SPLIT")) return "SPLIT";
  if (type.includes("INTEREST") || type.includes("DEPOSIT") || type.includes("INBOUND") || type.includes("TRANSFER_IN") || type.includes("CREDIT")) return "DEPOSIT";
  if (type.includes("WITHDRAW") || type.includes("OUTBOUND") || type.includes("TRANSFER_OUT") || type.includes("CARD") || type.includes("PAYMENT")) return "WITHDRAWAL";
  if (type.includes("FEE") || type.includes("TAX")) return "FEE";
  if (cat.includes("CASH") && amount !== null) return amount >= 0 ? "DEPOSIT" : "WITHDRAWAL";
  return null;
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
    const type = mapType(get("type") ?? "", get("category") ?? "", amount);
    if (!type) { skipped.push({ line: i + 1, reason: `Tipo non supportato: ${get("type") ?? "?"}` }); continue; }
    const executedAt = parseDate(get("datetime")) ?? parseDate(get("date"));
    if (!executedAt) { skipped.push({ line: i + 1, reason: "Data non valida" }); continue; }

    const shares = parseNumber(get("shares"));
    const rawPrice = parseNumber(get("price"));
    const fees = Math.abs(parseNumber(get("fee")) ?? 0) + Math.abs(parseNumber(get("tax")) ?? 0);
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
    const fingerprint = transactionId
      || createHash("sha256").update([executedAt, type, symbol ?? "", quantity ?? "", price ?? "", amount ?? "", name ?? ""].join("|")).digest("hex").slice(0, 40);

    rows.push({
      externalId: `tr:${fingerprint}`.slice(0, 180),
      type,
      executedAt,
      symbol: type === "DEPOSIT" || type === "WITHDRAWAL" || type === "FEE" ? null : symbol,
      name,
      assetClass: (get("assetClass") ?? "").trim().toUpperCase() || null,
      quantity,
      price,
      fees,
      currency,
      amount,
      notes: (get("description") ?? "").trim() || null,
    });
  }

  return { rows, skipped, totalLines: lines.length - 1 };
}
