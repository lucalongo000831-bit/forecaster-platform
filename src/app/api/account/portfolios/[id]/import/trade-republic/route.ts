import { createRequestContext } from "@/lib/server/request-context";
import { requireAccount } from "@/lib/server/account-route";
import { assertSameOrigin } from "@/lib/server/csrf";
import { jsonFailure, jsonSuccess } from "@/lib/server/api-response";
import { AppError } from "@/lib/server/app-error";
import { accountIdSchema } from "@/schemas";
import { importTradeRepublicCsv } from "@/services/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const MAX_CSV_BYTES = 2_000_000;

/**
 * Upload the official Trade Republic transaction CSV (text/csv body).
 * No Trade Republic number/PIN is requested or stored; deduplication
 * happens server-side on the transaction id.
 */
export async function POST(request: Request, { params }: Context) {
  const context = createRequestContext(request);
  try {
    assertSameOrigin(request);
    const user = await requireAccount(request, context, false);
    const id = accountIdSchema.parse((await params).id);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_CSV_BYTES) {
      throw new AppError("BAD_REQUEST", "File CSV troppo grande (max 2 MB)", 413);
    }
    const csv = await request.text();
    if (new TextEncoder().encode(csv).byteLength > MAX_CSV_BYTES) {
      throw new AppError("BAD_REQUEST", "File CSV troppo grande (max 2 MB)", 413);
    }
    if (!csv.trim()) throw new AppError("BAD_REQUEST", "File CSV vuoto", 400);
    const result = await importTradeRepublicCsv(user.id, id, csv);
    return jsonSuccess(result, context, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonFailure(error, context);
  }
}
