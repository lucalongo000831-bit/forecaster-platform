import { NextResponse } from "next/server";
import { accessCookie, accessOptions, privateHeaders } from "@/lib/server/access-gate";
import { isAccessPost } from "@/lib/server/access-request";

export const runtime = "nodejs";

export function POST(request: Request) {
  if (!isAccessPost(request)) return new NextResponse(null, { status: 403, headers: privateHeaders });
  const response = new NextResponse(null, { status: 204, headers: privateHeaders });
  response.cookies.set(accessCookie, "", { ...accessOptions, maxAge: 0 });
  return response;
}
