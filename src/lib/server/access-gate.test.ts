import { randomBytes, scryptSync } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import { POST as unlock } from "@/app/api/access/unlock/route";
import { POST as lock } from "@/app/api/access/lock/route";
import { accessCookie, accessLifetime, gateConfig, hasAccess, internalDestination, issueAccess } from "./access-gate";
import { jsonSuccess } from "./api-response";
import { reserveAttempt } from "./access-attempts";
import { isAccessPost } from "./access-request";
import { getRedis } from "./redis";

vi.mock("./redis", () => ({ getRedis: vi.fn(() => null), privacySafeKey: (ip: string) => ip }));
const origin = "https://kairo.test";
const password = randomBytes(24).toString("hex");
const salt = randomBytes(16);
const key = scryptSync(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 });
const hash = ["scrypt-v1", salt.toString("hex"), key.toString("hex")].join(":");
const page = (path: string, cookie = "") => proxy(new NextRequest(origin + path, { headers: { cookie } }));
const post = (value: string, headers = {}) => new Request(origin + "/api/access/unlock", {
  method: "POST", headers: { origin, "content-type": "application/json", ...headers },
  body: JSON.stringify({ password: value, next: "/calendar?day=1" }),
});
let clock = Date.now();
beforeEach(() => {
  clock += 3600000;
  vi.spyOn(Date, "now").mockReturnValue(clock);
  vi.stubEnv("KAIRO_ACCESS_GATE_ENABLED", "true");
  vi.stubEnv("KAIRO_ACCESS_SESSION_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("KAIRO_ACCESS_SESSION_VERSION", "1");
  vi.stubEnv("KAIRO_ACCESS_PASSWORD_HASH", hash);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

it.each(["/", "/login", "/register", "/settings", "/portfolio", "/dashboard", "/watchlists",
  "/instrument/nasdaqgs/nvda/technical", "/instrument/crypto/btc/analysis", "/sitemap.xml", "/_next/image"])(
  "requires platform access before %s even with a personal cookie", path => {
    const response = page(path, "kairo_session=personal");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")?.startsWith(origin + "/access?next=")).toBe(true);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

it("returns only a denial for direct APIs; machine exceptions are exact", () => {
  for (const path of ["/api/market/quote", "/api/watchlists", "/api/auth/login", "/api/health", "/api/cron/daily/more"]) {
    expect(page(path).status).toBe(401);
  }
  for (const path of ["/api/cron/daily", "/api/health/providers", "/access", "/_next/static/file.css"]) {
    expect(page(path).headers.get("x-middleware-next")).toBe("1");
  }
  expect(page("/robots.txt").headers.get("x-robots-tag")).toContain("noarchive");
});

it("validates a password, persists a distinct authorization and locks only that cookie", async () => {
  expect((await unlock(post("incorrect"))).status).toBe(401);
  expect((await unlock(post(password, { origin: "https://other.test" }))).status).toBe(403);
  const response = await unlock(post(password));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ next: "/calendar?day=1" });
  const cookie = response.cookies.get(accessCookie)!;
  expect(cookie).toMatchObject({ maxAge: accessLifetime, httpOnly: true, sameSite: "lax", path: "/" });
  expect(response.cookies.getAll()).toHaveLength(1);
  expect(cookie.value.includes(password) || cookie.value.includes(hash)).toBe(false);
  expect(page("/calendar", accessCookie + "=" + cookie.value).headers.get("x-middleware-next")).toBe("1");
  const locked = lock(post(""));
  expect(locked.cookies.getAll()).toHaveLength(1);
  expect(locked.cookies.get(accessCookie)?.maxAge).toBe(0);
  expect(lock(post("", { origin: "https://other.test" })).status).toBe(403);
});

it("rejects forged, expired, future and rotated authorizations", () => {
  const token = issueAccess(gateConfig()!);
  expect(hasAccess(token)).toBe(true);
  for (const bad of ["", "v1", token + ".", token.slice(0, -2) + "zz", token.replace(/\.[a-f0-9]{64}$/, "." + "0".repeat(64))]) {
    expect(hasAccess(bad)).toBe(false);
  }
  vi.mocked(Date.now).mockReturnValue(clock - 2000);
  expect(hasAccess(token)).toBe(false);
  vi.mocked(Date.now).mockReturnValue(clock + accessLifetime * 1000);
  expect(hasAccess(token)).toBe(false);
  vi.mocked(Date.now).mockReturnValue(clock);
  vi.stubEnv("KAIRO_ACCESS_SESSION_VERSION", "2");
  expect(hasAccess(token)).toBe(false);
  vi.stubEnv("KAIRO_ACCESS_SESSION_VERSION", "1");
  vi.stubEnv("KAIRO_ACCESS_PASSWORD_HASH", hash.slice(0, -64) + randomBytes(32).toString("hex"));
  expect(hasAccess(token)).toBe(false);
});

it("protects missing, malformed and unprovisioned Preview configurations", async () => {
  vi.stubEnv("KAIRO_ACCESS_SESSION_SECRET", "");
  expect((await unlock(post(password))).status).toBe(503);
  expect(page("/").status).toBe(303);
  vi.stubEnv("KAIRO_ACCESS_GATE_ENABLED", undefined);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(page("/").status).toBe(303);
  vi.stubEnv("KAIRO_ACCESS_GATE_ENABLED", "false");
  expect(page("/").status).toBe(200);
});

it("validates internal return paths before and after normalization", () => {
  for (const path of ["https://other.test", "//other.test", "/%2fother", "/%255cother", "/a/..//other", "/access", "/api/foo", "/%00"]) {
    expect(internalDestination(path)).toBe("/dashboard");
  }
  const path = "/instrument/idx/%5Egspc/overview?q=a%20b";
  expect(internalDestination(path)).toBe(path);
});

it("accepts loopback normalization only for a matching local host and port", () => {
  const local = (host: string) => new Request("http://localhost:3333/api/access/lock", {
    method: "POST", headers: { origin: "http://127.0.0.1:3333", host, "content-type": "application/json" },
  });
  expect(isAccessPost(local("127.0.0.1:3333"))).toBe(true);
  expect(isAccessPost(local("localhost:3333"))).toBe(false);
  expect(isAccessPost(post("", { "sec-fetch-site": "cross-site" }))).toBe(false);
});

it("requires distributed throttling on Vercel Production", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await unlock(post(password))).status).toBe(503);
});

it("overrides public CDN policies on financial responses", () => {
  const response = jsonSuccess({}, { requestId: "test", ip: "", startedAt: clock }, {
    headers: { "Cache-Control": "public, s-maxage=300", "CDN-Cache-Control": "public" },
  });
  for (const header of ["cache-control", "cdn-cache-control", "vercel-cdn-cache-control"]) {
    expect(response.headers.get(header)).toContain("no-store");
  }
});

it("refunds success, ignores arbitrary forwarded addresses and limits five failures for 15 minutes", async () => {
  vi.stubEnv("VERCEL", undefined);
  expect((await unlock(post(password))).status).toBe(200);
  for (let i = 1; i <= 5; i++) {
    expect((await unlock(post("", { "x-forwarded-for": "192.0.2." + i }))).status).toBe(401);
  }
  expect((await unlock(post(password))).status).toBe(429);
  vi.mocked(Date.now).mockReturnValue(clock + 900000);
  expect((await unlock(post(password))).status).toBe(200);
});

it("bounds global hashing across trusted edge addresses and fails closed on Redis errors", async () => {
  vi.stubEnv("VERCEL", "1");
  const attempt = (i: number) => reserveAttempt(new Headers({ "x-vercel-forwarded-for": "192.0.2." + i }));
  for (let i = 1; i <= 60; i++) expect(await attempt(i)).toBeTypeOf("function");
  expect(await attempt(61)).toBeNull();
  vi.mocked(getRedis).mockReturnValueOnce({ eval: vi.fn().mockRejectedValue(new Error()) } as unknown as ReturnType<typeof getRedis>);
  expect((await unlock(post(password))).status).toBe(503);
});
