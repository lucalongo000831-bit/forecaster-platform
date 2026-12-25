import { describe, expect, it } from "vitest";
import { freshnessLabel, instrumentModuleHref } from "./instrument-modules";

describe("instrument module routing", () => {
  it("routes overview hrefs to Friday modules", () => {
    expect(instrumentModuleHref("/instrument/US/NVDA/overview", "seasonality")).toBe("/instrument/US/NVDA/seasonality");
    expect(instrumentModuleHref("/dashboard", "technical")).toBe("/dashboard");
  });
  it("labels delayed and demo data explicitly", () => {
    expect(freshnessLabel({ isDelayed: true, source: "mock" })).toContain("Delayed");
    expect(freshnessLabel({ isDelayed: true, source: "mock" })).toContain("Demo data");
    expect(freshnessLabel({})).toBe("Freshness unavailable");
  });
});
