import { describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/schemas/env", () => ({ getServerEnvironment: () => env.current }));

import { isProviderLicensedForUse } from "./licensing";

describe("commercial display gate", () => {
  it("private mode allows every provider", () => {
    env.current = { FRIDAY_DATA_USE_MODE: "private" };
    expect(isProviderLicensedForUse("yahoo")).toBe(true);
  });
  it("commercial mode blocks personal-plan providers, keeps public sources", () => {
    env.current = { FRIDAY_DATA_USE_MODE: "commercial", COINGECKO_API_MODE: "demo" };
    expect(isProviderLicensedForUse("yahoo")).toBe(false);
    expect(isProviderLicensedForUse("fmp")).toBe(false);
    expect(isProviderLicensedForUse("massive")).toBe(false);
    expect(isProviderLicensedForUse("sec-edgar")).toBe(true);
    expect(isProviderLicensedForUse("coingecko")).toBe(false);
  });
  it("commercial mode allows explicitly licensed providers and CoinGecko pro", () => {
    env.current = { FRIDAY_DATA_USE_MODE: "commercial", FRIDAY_LICENSED_PROVIDERS: "massive, fmp, twelvedata", COINGECKO_API_MODE: "pro", COINGECKO_API_KEY: "x" };
    expect(isProviderLicensedForUse("massive")).toBe(true);
    expect(isProviderLicensedForUse("eodhd")).toBe(false);
    expect(isProviderLicensedForUse("twelvedata")).toBe(true);
    expect(isProviderLicensedForUse("coingecko")).toBe(true);
  });
});

describe("free legal stack gate", () => {
  it("free mode keeps only official public sources", () => {
    env.current = { FRIDAY_DATA_USE_MODE: "free", COINGECKO_API_MODE: "pro", COINGECKO_API_KEY: "x", FRIDAY_LICENSED_PROVIDERS: "yahoo,twelvedata" };
    expect(isProviderLicensedForUse("sec-edgar")).toBe(true);
    expect(isProviderLicensedForUse("esef")).toBe(true);
    for (const p of ["yahoo","fmp","massive","eodhd","finnhub","alpha-vantage","twelvedata","coingecko"] as const) expect(isProviderLicensedForUse(p)).toBe(false);
  });
});
