import { openAiMonitorStream } from "@/server/ai-admin-service";
import { requireAdminSession } from "@/server/admin-service";
import { adminErrorResponse } from "@/server/admin/http";
import { getCurrentSession } from "@/server/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin live job monitor over SSE (Redis pub/sub fan-in), re-checking the Admin session. */
export async function GET(request: Request) {
  try {
    const session = await requireAdminSession(request.headers);
    const headers = new Headers(request.headers);
    const stream = await openAiMonitorStream({
      adminId: session.account.id,
      signal: request.signal,
      isSessionActive: async () => {
        const current = await getCurrentSession(headers);
        return current?.account.id === session.account.id && current.account.isAdmin;
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
