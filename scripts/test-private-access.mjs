// Run from a clean production build. No real credentials, saved browser state or traces.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { accessConfig } from "./access-credentials.mjs";

const password = randomBytes(24).toString("hex");
const config = accessConfig(password);
// NextURL represents the loopback host as localhost, including in the account CSRF checks.
const origin = "http://localhost:33148";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "33148"], {
  stdio: "ignore",
  env: { PATH: process.env.PATH, ...config, KAIRO_E2E_RUN: "playwright", KAIRO_E2E_PROVIDER_FIXTURES: "true",
    NEXT_TELEMETRY_DISABLED: "1", ENABLE_KAIRO_AI: "false", NODE_ENV: "production" },
});
let browser;
let phase = "start";
function check(ok, name) {
  if (!ok) throw new Error(name);
  console.log("PASS", name);
}
try {
  for (let i = 0; i < 50; i++) {
    await delay(200);
    if (server.exitCode !== null) throw new Error("Server not running");
    if (await fetch(origin + "/access").then(r => r.ok).catch(() => false)) break;
  }
  const path = "/instrument/nasdaqgs/nvda/technical?range=1Y";
  const api = "/api/market/status?market=US";
  const get = (url, headers = {}) => fetch(origin + url, { redirect: "manual", headers });
  for (const url of ["/", path, "/watchlists", "/login", "/register", "/sitemap.xml", "/portfolio", "/calendar"]) {
    const response = await get(url);
    const target = response.headers.get("location");
    check(response.status === 303 && target?.includes("/access?next="),
      url + " " + response.status + " " + (target ? new URL(target, origin).pathname : "-"));
  }
  check((await get(path, { RSC: "1" })).status === 303, "RSC");
  check((await get(api)).status === 401 && (await get("/api/auth/session")).status === 401, "API");
  check((await get("/api/health/providers")).status === 403, "independent health authentication");
  check((await get("/api/cron/daily")).status === 403, "independent cron authentication");
  phase = "browser";
  browser = await chromium.launch({ channel: process.platform === "darwin" ? "chrome" : undefined });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", () => errors.push(true));
  await page.goto(origin + path);
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 820 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "layout " + width);
    if (process.env.KAIRO_ACCESS_SCREENSHOTS === "1") await page.screenshot({ path: "gate-" + width + ".png" });
  }
  const input = page.getByLabel("Access password", { exact: true });
  const submit = page.getByRole("button", { name: "Unlock Platform" });
  await page.getByRole("button", { name: "Show password" }).click();
  check(await input.getAttribute("type") === "text", "visibility");
  await page.getByRole("button", { name: "Hide password" }).click();
  phase = "password";
  async function attempt(value) {
    await input.fill(value);
    const response = page.waitForResponse(r => r.url().endsWith("/api/access/unlock"));
    await submit.click();
    return (await response).status();
  }
  const wrong = await attempt("invalid");
  check(wrong === 401, "wrong password HTTP " + wrong);
  await page.getByText(/Incorrect password/).waitFor();
  const valid = await attempt(password);
  check(valid === 200, "unlock HTTP " + valid);
  phase = "deep link";
  await page.waitForURL(origin + path);
  const cookie = (await page.context().cookies()).find(c => c.name === "__Host-kairo_access");
  check(cookie?.httpOnly && cookie.secure && cookie.sameSite === "Lax" && cookie.path === "/" &&
    Math.abs(cookie.expires - Date.now() / 1000 - 2592000) < 60, "secure 30 day session");
  const html = await page.content();
  check(![password, config.KAIRO_ACCESS_PASSWORD_HASH, config.KAIRO_ACCESS_SESSION_SECRET].some(v => html.includes(v)), "no secret in DOM");
  await page.reload();
  check(page.url() === origin + path, "persisted");
  const authorized = await page.request.get(origin + api);
  check(authorized.ok() && authorized.headers()["cache-control"].includes("no-store") &&
    (await get(api)).status === 401, "private cache after warm-up");
  check((await (await page.request.get(origin + "/api/auth/session")).json()).data === null, "no personal session granted");
  check((await page.request.post(origin + "/api/auth/logout", { headers: { origin } })).ok() &&
    (await page.request.get(origin + api)).ok(), "personal logout preserves platform access");
  phase = "lock";
  await page.context().addCookies([{ name: "kairo_session", value: "unrelated", url: origin, httpOnly: true }]);
  await page.getByRole("button", { name: "Open tools" }).click();
  await page.getByRole("button", { name: "Lock Platform" }).click();
  await page.waitForURL(origin + "/access");
  const cookies = await page.context().cookies();
  check(cookies.some(c => c.name === "kairo_session") && !cookies.some(c => c.name === cookie.name), "platform-only lock");
  check((await page.request.get(origin + api)).status() === 401, "API after lock");
  check(errors.length === 0, "browser errors absent");
} catch (error) {
  const safe = error.message.split("\n")[0].replaceAll(password, "[redacted]");
  console.error("FAIL", phase, safe.slice(0, 120));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
