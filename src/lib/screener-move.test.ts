import { describe, expect, it } from "vitest";

import { matchesMove, moveBreadth, parseMoveFilter } from "./screener-move";

describe("screener day-move filter", () => {
  it("parses only known filters", () => {
    expect(parseMoveFilter("big-up")).toBe("big-up");
    expect(parseMoveFilter("nonsense")).toBe("all");
    expect(parseMoveFilter(undefined)).toBe("all");
  });

  it("matches gainers, losers and 2% moves, never unquoted rows", () => {
    expect(matchesMove(0.4, "gainers")).toBe(true);
    expect(matchesMove(-0.4, "gainers")).toBe(false);
    expect(matchesMove(-2, "big-down")).toBe(true);
    expect(matchesMove(1.99, "big-up")).toBe(false);
    expect(matchesMove(undefined, "losers")).toBe(false);
    expect(matchesMove(undefined, "all")).toBe(true);
  });

  it("computes breadth and median from quoted rows only", () => {
    const breadth = moveBreadth([
      { symbol: "AAA", changePercent: 3 },
      { symbol: "BBB", changePercent: -1 },
      { symbol: "CCC", changePercent: 0 },
      { symbol: "DDD", changePercent: 1 },
      { symbol: "EEE" },
    ]);
    expect(breadth).toMatchObject({ quoted: 4, gainers: 2, losers: 1, flat: 1, medianChange: 0.5 });
    expect(breadth.best?.symbol).toBe("AAA");
    expect(breadth.worst?.symbol).toBe("BBB");
    expect(moveBreadth([]).medianChange).toBeNull();
  });
});
