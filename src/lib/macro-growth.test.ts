import { describe, expect, it } from "vitest";
import { macroGrowthPercent } from "./macro-growth";

describe("macroGrowthPercent", () => {
  it("computes YoY from a GDP level instead of showing the level as percent", () => {
    const points = [6202, 6150, 6100, 6050, 6000].map((value) => ({ value, unit: "billions USD" }));
    expect(macroGrowthPercent(points, 4)).toBeCloseTo(3.37, 2);
  });
  it("passes through a ready percent", () => {
    expect(macroGrowthPercent([{ value: 2.7, unit: "%" }], 12)).toBe(2.7);
  });
  it("rejects a lone level with no prior period", () => {
    expect(macroGrowthPercent([{ value: 6202, unit: "billions USD" }], 4)).toBeNull();
    expect(macroGrowthPercent([{ value: 314.5, unit: "index" }], 12)).toBeNull();
  });
  it("rejects implausible computed growth", () => {
    const points = [{ value: 9000, unit: "billions" }, { value: 1, unit: "billions" }];
    expect(macroGrowthPercent(points, 1)).toBeNull();
  });
});
