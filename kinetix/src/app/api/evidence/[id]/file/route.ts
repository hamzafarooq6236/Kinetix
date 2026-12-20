import { requireSession } from "@/server/auth-service";
import { verificationErrorResponse } from "@/server/verification/http";
import { authorizeAndStreamEvidence } from "@/server/verification-service";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;

    const streamed = await authorizeAndStreamEvidence({
      viewerAccountId: active.account.id,
      evidenceId: id,
      abortSignal: request.signal,
    });

    const csp =
      streamed.fileMime === "application/pdf"
        ? "default-src 'none'; frame-ancestors 'self'; object-src 'self'; style-src 'unsafe-inline'"
        : "default-src 'none'; img-src 'self'; frame-ancestors 'self'; sandbox";

    const headers = new Headers({
      "Content-Type": streamed.fileMime,
      "Content-Disposition": `inline; filename="${streamed.fileName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": csp,
      "X-Kinetix-Audit-Id": streamed.auditEventId,
    });

    if (streamed.contentLength !== null) {
      headers.set("Content-Length", String(streamed.contentLength));
    }

    return new Response(streamed.stream, { status: 200, headers });
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
