import "server-only";

import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { getRedis, privacySafeKey } from "./redis";

const ipWindow = 15 * 60_000;
const ipLimit = 5;
const globalWindow = 60_000;
const globalLimit = 60;

// Reserve before hashing, atomically across workers. Successful comparisons
// refund their IP slot only; the global budget also bounds successful work.
const reserve = `
  for i = 1, 2 do
    redis.call("ZREMRANGEBYSCORE", KEYS[i], "-inf", ARGV[1] - ARGV[i+2])
    if redis.call("ZCARD", KEYS[i]) >= tonumber(ARGV[i+4]) then return 0 end
  end
  for i = 1, 2 do
    redis.call("ZADD", KEYS[i], ARGV[1], ARGV[2])
    redis.call("PEXPIRE", KEYS[i], ARGV[i+2])
  end
  return 1
`;

type Attempt = { at: number; ip: string; refunded: boolean };
let recent: Attempt[] = [];

export async function reserveAttempt(headers: Headers) {
  const forwarded = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for") : null;
  // Outside a trusted edge, collapse to one bucket rather than accept a spoofable header.
  const ip = privacySafeKey(forwarded && isIP(forwarded) ? forwarded : "shared");
  const now = Date.now();
  const redis = getRedis();
  if (redis) {
    const prefix = "kairo:{access:" + (process.env.VERCEL_ENV ?? "local") + "}:";
    const id = randomUUID();
    const accepted = await redis.eval(reserve, [prefix + ip, prefix + "total"],
      [now, id, ipWindow, globalWindow, ipLimit, globalLimit]);
    if (accepted !== 1) return null;
    return async () => { await redis.zrem(prefix + ip, id); };
  }

  // On a production fleet, a per-instance limit cannot enforce the global policy.
  if (process.env.VERCEL_ENV === "production") throw new Error("Distributed limiter unavailable");

  // The global budget bounds this fallback to at most 900 entries per process.
  recent = recent.filter(item => now - item.at < ipWindow);
  if (recent.filter(item => !item.refunded && item.ip === ip).length >= ipLimit ||
      recent.filter(item => now - item.at < globalWindow).length >= globalLimit) return null;
  const attempt = { at: now, ip, refunded: false };
  recent.push(attempt);
  return async () => { attempt.refunded = true; };
}
