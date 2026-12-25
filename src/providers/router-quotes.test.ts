import { describe, expect, it } from "vitest";
import { mergeQuoteBatches } from "./router";

const quote = (symbol: string, price: number, source: string) => ({ symbol, price, source });

describe("mergeQuoteBatches", () => {
  it("keeps the first provider's quote and fills only missing symbols", () => {
    const { quotes, missing } = mergeQuoteBatches(
      ["NVDA", "AAPL", "CRDO"],
      [
        [quote("NVDA", 141.09, "yahoo"), quote("AAPL", 260.1, "yahoo")],
        [quote("NVDA", 999, "massive"), quote("CRDO", 150.5, "massive")],
      ],
    );
    expect(quotes.map((q) => [q.symbol, q.price, q.source])).toEqual([
      ["NVDA", 141.09, "yahoo"],
      ["AAPL", 260.1, "yahoo"],
      ["CRDO", 150.5, "massive"],
    ]);
    expect(missing).toEqual([]);
  });

  it("reports symbols nobody returned instead of inventing them", () => {
    const { quotes, missing } = mergeQuoteBatches(["NVDA", "ZZZZ"], [[quote("NVDA", 141.09, "yahoo")]]);
    expect(quotes).toHaveLength(1);
    expect(missing).toEqual(["ZZZZ"]);
  });

  it("ignores unrequested symbols and preserves request order", () => {
    const { quotes } = mergeQuoteBatches(["AAPL", "NVDA"], [[quote("NVDA", 1, "yahoo"), quote("TSLA", 2, "yahoo"), quote("AAPL", 3, "yahoo")]]);
    expect(quotes.map((q) => q.symbol)).toEqual(["AAPL", "NVDA"]);
  });
});
