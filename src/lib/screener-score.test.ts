import { describe, expect, it } from "vitest";

import { matchesScore, parseScoreFilter, screenerScores } from "./screener-score";

const rows = [
  { symbol: "AAA", price: 110, changePercent: 5, volume: 10_000_000, dayHigh: 112, dayLow: 100 },
  { symbol: "BBB", price: 50, changePercent: 0, volume: 1_000_000, dayHigh: 52, dayLow: 48 },
  { symbol: "CCC", price: 20, changePercent: -4, volume: 10_000, dayHigh: 21, dayLow: 19 },
  { symbol: "DDD", price: 10 },
];

describe("screenerScores", () => {
  it("ranks momentum and liquidity within the universe", () => {
    const scores = screenerScores(rows);
    expect(scores.get("AAA")!.score!).toBeGreaterThan(scores.get("BBB")!.score!);
    expect(scores.get("BBB")!.score!).toBeGreaterThan(scores.get("CCC")!.score!);
  });

  it("never invents a score without inputs", () => {
    expect(screenerScores(rows).get("DDD")!.score).toBeNull();
  });

  it("re-weights missing inputs instead of zero-filling", () => {
    const scores = screenerScores([
      { symbol: "AAA", price: 10, changePercent: 2 },
      { symbol: "BBB", price: 10, changePercent: -2 },
    ]);
    expect(scores.get("AAA")!.score).toBe(75);
    expect(scores.get("BBB")!.score).toBe(25);
  });
});

describe("score filter", () => {
  it("parses and matches", () => {
    expect(parseScoreFilter("70")).toBe("70");
    expect(parseScoreFilter("nope")).toBe("all");
    expect(matchesScore(72, "70")).toBe(true);
    expect(matchesScore(20, "30")).toBe(true);
    expect(matchesScore(null, "50")).toBe(false);
    expect(matchesScore(null, "all")).toBe(true);
  });
});
