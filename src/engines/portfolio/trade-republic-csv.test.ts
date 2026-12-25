import { describe, expect, it } from "vitest";
import { parseTradeRepublicCsv } from "./trade-republic-csv";

const HEADER = "datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id";

describe("parseTradeRepublicCsv", () => {
  it("parses the official export: buy, sell, dividend, deposit", () => {
    const csv = [HEADER,
      "2026-12-01T10:15:00.000Z,2026-12-01,DEFAULT,TRADING,BUY,STOCK,NVIDIA Corp,US67066G1040,2,150.25,-301.50,-1.00,0,EUR,,,,,tx-1",
      "2026-12-10T10:15:00.000Z,2026-12-10,DEFAULT,TRADING,SELL,STOCK,NVIDIA Corp,US67066G1040,1,170,168.50,-1.00,-0.50,EUR,,,,,tx-2",
      "2026-12-15T08:00:00.000Z,2026-12-15,DEFAULT,TRADING,DIVIDEND,STOCK,NVIDIA Corp,US67066G1040,1,0.04,0.04,0,0,EUR,,,,,tx-3",
      "2026-11-30T09:00:00.000Z,2026-11-30,DEFAULT,CASH,DEPOSIT,,,,,,1000,0,0,EUR,,,,,tx-4",
    ].join("\n");
    const { rows, skipped } = parseTradeRepublicCsv(csv);
    expect(skipped).toHaveLength(0);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ type: "BUY", symbol: "US67066G1040", quantity: 2, price: 150.25, fees: 1, externalId: "tr:tx-1" });
    expect(rows[1]).toMatchObject({ type: "SELL", fees: 1.5 });
    expect(rows[2]).toMatchObject({ type: "DIVIDEND", quantity: 1 });
    expect(rows[3]).toMatchObject({ type: "DEPOSIT", symbol: null, quantity: 1000 });
  });

  it("is stable for deduplication when transaction_id is missing", () => {
    const csv = [HEADER,
      "2026-12-01T10:15:00.000Z,2026-12-01,DEFAULT,TRADING,BUY,ETF,World ETF,IE00B4L5Y983,1.5,90,-136,-1,0,EUR,,,,,",
    ].join("\n");
    const first = parseTradeRepublicCsv(csv).rows[0].externalId;
    const second = parseTradeRepublicCsv(csv).rows[0].externalId;
    expect(first).toBe(second);
    expect(first.startsWith("tr:")).toBe(true);
  });

  it("accepts semicolons and decimal commas, skips unsupported rows", () => {
    const csv = [
      "date;type;name;symbol;shares;price;amount;fee;tax;currency",
      "01.12.2026;BUY;Apple;US0378331005;0,5;200,50;-101,25;-1;0;EUR",
      "02.12.2026;SOMETHING_ELSE;;;;;;0;0;EUR",
    ].join("\n");
    const { rows, skipped } = parseTradeRepublicCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: "BUY", quantity: 0.5, price: 200.5, fees: 1 });
    expect(skipped).toHaveLength(1);
  });

  it("keeps cash kinds distinct and never persists cash descriptions", () => {
    const csv = [HEADER,
      "2026-12-01T10:15:00.000Z,2026-12-01,DEFAULT,TRADING,BUY,DERIVATIVE,Long Faktor Optionsschein 2,DE000EXAMPLE1,10,5,-51,-1,0,EUR,,,,\"Buy trade DE000EXAMPLE1 Faktor Optionsschein auf EXAMPLE GROUP, quantity: 10\",tx-10",
      "2026-12-02T10:15:00.000Z,2026-12-02,DEFAULT,CASH,CARD_TRANSACTION,,Shop Name,,,, -20,0,0,EUR,,,,Card payment,tx-11",
      "2026-12-03T10:15:00.000Z,2026-12-03,DEFAULT,CASH,INTEREST_PAYMENT,,,,,,1.05,0,0,EUR,,,,Interest,tx-12",
      "2026-12-04T10:15:00.000Z,2026-12-04,DEFAULT,CASH,TRANSFER_INSTANT_INBOUND,,Person Name,,,,500,0,0,EUR,,,,Transfer,tx-13",
      "2026-12-05T10:15:00.000Z,2026-12-05,DEFAULT,CASH,TRANSFER_INSTANT_OUTBOUND,,Person Name,,,,-200,0,0,EUR,,,,Transfer,tx-14",
    ].join("\n");
    const { rows, skipped } = parseTradeRepublicCsv(csv);
    expect(skipped).toHaveLength(0);
    expect(rows[0]).toMatchObject({ kind: "BUY", assetClass: "DERIVATIVE", direction: "LONG", factor: 2, underlying: "EXAMPLE GROUP" });
    expect(rows[1]).toMatchObject({ kind: "CARD", type: "WITHDRAWAL", name: null, symbol: null });
    expect(rows[2]).toMatchObject({ kind: "INTEREST", type: "DEPOSIT" });
    expect(rows[3]).toMatchObject({ kind: "TRANSFER_IN", type: "DEPOSIT", name: null });
    expect(rows[4]).toMatchObject({ kind: "TRANSFER_OUT", type: "WITHDRAWAL", name: null });
    for (const row of rows) {
      expect(row.notes).not.toContain("Shop Name");
      expect(row.notes).not.toContain("Person Name");
      expect(row.notes).not.toContain("Card payment");
    }
  });

  it("rejects files that are not the official export", () => {
    expect(() => parseTradeRepublicCsv("a,b,c\n1,2,3")).toThrow();
  });
});
