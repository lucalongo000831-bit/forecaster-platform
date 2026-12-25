import { describe, expect, it } from "vitest";
import { checkoutOpen, launchGates, PLANS, prizesPromised } from "./commercial";

describe("commercial launch gates", () => {
  it("keeps checkout and prizes closed by default (no purchase, no promise)", () => {
    expect(checkoutOpen(launchGates({}))).toBe(false);
    expect(prizesPromised(launchGates({}))).toBe(false);
  });
  it("opens checkout only with licence + approved terms, prizes need prize rules too", () => {
    const env = { FRIDAY_DATA_DISPLAY_LICENCE: "true", FRIDAY_TERMS_COUNSEL_APPROVED: "true" };
    expect(checkoutOpen(launchGates(env))).toBe(true);
    expect(prizesPromised(launchGates(env))).toBe(false);
    expect(prizesPromised(launchGates({ ...env, FRIDAY_PRIZE_RULES_APPROVED: "true" }))).toBe(true);
  });
  it("has a free plan and a clearly proposed premium price", () => {
    expect(PLANS[0].priceLabel).toBe("€0");
    expect(PLANS[1].cadence).toContain("not yet on sale");
  });
});
