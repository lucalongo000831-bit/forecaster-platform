import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { canonicalizeLegacyCryptoPathname } from "@/lib/instrument-identity";
import { accessCookie, gateEnabled, hasAccess, internalDestination, privateHeaders } from "@/lib/server/access-gate";

// Exact GET routes only. Their handlers still require their own machine credentials.
const machineRoutes = new Set([
  "/api/cron/daily", "/api/cron/alerts", "/api/cron/data-v2",
  "/api/health/database", "/api/health/providers",
]);

function protectedResponse(response: NextResponse) {
  for (const [key, value] of Object.entries(privateHeaders)) response.headers.set(key, value);
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const enabled = gateEnabled();
  if (enabled) {
    const read = request.method === "GET" || request.method === "HEAD";
    if (read && (pathname === "/icon.png" || pathname === "/apple-icon.png" ||
        pathname === "/manifest.webmanifest" ||
        pathname === "/opengraph-image.jpg" || pathname.startsWith("/_next/static/"))) {
      return NextResponse.next();
    }
    if (read && pathname === "/robots.txt") {
      return new NextResponse("User-agent: *\nDisallow: /\n", {
        headers: { ...privateHeaders, "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    if (read && pathname === "/sitemap.xml") {
      return new NextResponse(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n',
        { headers: { ...privateHeaders, "Content-Type": "application/xml; charset=utf-8" } },
      );
    }
    if ((read && pathname === "/access") ||
        (request.method === "POST" && (pathname === "/api/access/unlock" || pathname === "/api/access/lock")) ||
        (request.method === "GET" && machineRoutes.has(pathname))) {
      return protectedResponse(NextResponse.next());
    }
    if (!hasAccess(request.cookies.get(accessCookie)?.value)) {
      if (!read || /^\/api(\/|$)/i.test(pathname)) {
        return NextResponse.json({ error: { code: "ACCESS_REQUIRED", message: "Restricted access" } },
          { status: 401, headers: privateHeaders });
      }
      const query = new URLSearchParams(searchParams);
      query.delete("_rsc");
      const next = internalDestination(pathname + (query.size ? "?" + query : ""));
      const access = new URL("/access", request.url);
      access.searchParams.set("next", next);
      return protectedResponse(NextResponse.redirect(access, 303));
    }
  }

  const canonical = canonicalizeLegacyCryptoPathname(pathname);
  const target = request.nextUrl.clone();
  if (canonical) target.pathname = canonical;
  const response = canonical ? NextResponse.redirect(target, 308) : NextResponse.next();
  return enabled ? protectedResponse(response) : response;
}
