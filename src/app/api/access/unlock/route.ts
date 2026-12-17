import { NextResponse } from "next/server";
import {
  accessCookie, accessLifetime, accessOptions, gateConfig, internalDestination,
  issueAccess, passwordMatches, privateHeaders,
} from "@/lib/server/access-gate";
import { isAccessPost, readAccessBody } from "@/lib/server/access-request";
import { reserveAttempt } from "@/lib/server/access-attempts";

export const runtime = "nodejs";
let hashing = 0;

function denied(status: number) {
  return NextResponse.json({ error: "Access denied" }, { status, headers: privateHeaders });
}

export async function POST(request: Request) {
  if (!isAccessPost(request)) return denied(403);
  const config = gateConfig();
  if (!config) return denied(503);
  const body = await readAccessBody(request);
  if (!body) return denied(400);
  try {
    const refund = await reserveAttempt(request.headers);
    if (!refund) return denied(429);
    if (hashing >= 3) {
      await refund();
      return denied(503);
    }
    hashing++;
    try {
      if (!await passwordMatches(body.password, config)) return denied(401);
    } finally {
      hashing--;
    }
    await refund();
    const response = NextResponse.json({ next: internalDestination(body.next) }, { headers: privateHeaders });
    response.cookies.set(accessCookie, issueAccess(config), { ...accessOptions, maxAge: accessLifetime });
    return response;
  } catch {
    // Do not log request bodies or silently disable throttling during a Redis outage.
    return denied(503);
  }
}
