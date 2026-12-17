import "server-only";

import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const accessLifetime = 30 * 24 * 60 * 60;
const secure = process.env.NODE_ENV === "production";
export const accessCookie = secure ? "__Host-kairo_access" : "kairo_access";
export const accessOptions = { httpOnly: true, secure, sameSite: "lax", path: "/" } as const;
export const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export function gateEnabled() {
  // A new Preview must not serve the platform while its credentials are being provisioned.
  const flag = process.env.KAIRO_ACCESS_GATE_ENABLED;
  return flag === undefined ? process.env.VERCEL_ENV === "preview" : flag !== "false";
}

export function gateConfig() {
  const hash = process.env.KAIRO_ACCESS_PASSWORD_HASH ?? "";
  const secret = process.env.KAIRO_ACCESS_SESSION_SECRET ?? "";
  const version = process.env.KAIRO_ACCESS_SESSION_VERSION ?? "";
  if (process.env.KAIRO_ACCESS_GATE_ENABLED !== "true" ||
      !/^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash) ||
      !/^[a-f0-9]{64}$/.test(secret) || new Set(secret).size < 8 ||
      secret === process.env.AUTH_SECRET || secret === process.env.CRON_SECRET ||
      !/^[1-9]\d{0,9}$/.test(version)) return null;
  // Bind the MAC key to both rotation mechanisms without putting the verifier in the token.
  const key = createHmac("sha256", Buffer.from(secret, "hex"))
    .update("kairo:access:v1:" + version + ":" + hash).digest();
  const [, salt, digest] = hash.split(":");
  return { key, salt: Buffer.from(salt, "hex"), digest: Buffer.from(digest, "hex") };
}

type Config = NonNullable<ReturnType<typeof gateConfig>>;

export async function passwordMatches(password: string, config: Config) {
  if (!password || Buffer.byteLength(password) > 512) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, config.salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
  return timingSafeEqual(derived, config.digest);
}

function mac(body: string, config: Config) {
  return createHmac("sha256", config.key).update(body).digest();
}

export function issueAccess(config: Config) {
  const body = "v1." + Math.floor(Date.now() / 1000) + "." + randomBytes(16).toString("hex");
  return body + "." + mac(body, config).toString("hex");
}

export function hasAccess(value: string | undefined) {
  if (!value || !/^v1\.\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value)) return false;
  const config = gateConfig();
  if (!config) return false;
  const [, issued, , signature] = value.split(".");
  const age = Math.floor(Date.now() / 1000) - Number(issued);
  return age >= 0 && age < accessLifetime &&
    timingSafeEqual(mac(value.slice(0, -65), config), Buffer.from(signature, "hex"));
}

export function internalDestination(value: unknown) {
  const fallback = "/dashboard";
  if (typeof value !== "string" || value.length > 2048) return fallback;
  try {
    const base = "https://internal.invalid";
    const url = new URL(value, base);
    let path = value.split(/[?#]/, 1)[0];
    for (let i = 0; i < 4; i++) {
      const normalized = new URL(path, base);
      if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") ||
          /[\p{Cc}]/u.test(path) || normalized.origin !== base ||
          normalized.pathname.startsWith("//") ||
          /^\/(access|api|_next)(\/|$)/i.test(normalized.pathname)) return fallback;
      if (!path.includes("%")) return url.pathname + url.search + url.hash;
      path = decodeURIComponent(path);
    }
  } catch { /* Only accept well-formed application paths. */ }
  return fallback;
}
