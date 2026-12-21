import { openAiJobEventStream } from "@/server/ai-service";
import { aiErrorResponse } from "@/server/ai/http";
import { getCurrentSession, requireSession } from "@/server/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** SSE job stream: step events + token chunks over Redis pub/sub, with a periodic session re-check. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const headers = new Headers(request.headers);

    const stream = await openAiJobEventStream({
      accountId: active.account.id,
      jobId: id,
      signal: request.signal,
      isSessionActive: async () => {
        const current = await getCurrentSession(headers);
        return current?.account.id === active.account.id;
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
    return aiErrorResponse(error);
  }
}
