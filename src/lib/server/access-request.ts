import "server-only";

export function isAccessPost(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  // Next normalizes 127.0.0.1 to localhost. Accept the literal loopback origin
  // only if the Host and port also match; never use a forwarded host.
  const loopback = new URL(url);
  loopback.hostname = "127.0.0.1";
  const local = url.hostname === "localhost" && origin === loopback.origin &&
    request.headers.get("host") === loopback.host;
  return request.method === "POST" && (!site || site === "same-origin") &&
    (origin === url.origin || local) && request.headers.get("content-type")?.split(";")[0] === "application/json";
}

export async function readAccessBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 8192) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return typeof data?.password === "string" ? { password: data.password as string, next: data.next as unknown } : null;
  } catch {
    return null;
  }
}
