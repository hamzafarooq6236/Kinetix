import { requireSession } from "@/server/auth-service";
import { requestMatchRerun } from "@/server/matching-service";
import { matchingErrorResponse, matchingJsonResponse } from "@/server/matching/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Explicit Client re-run: queues a new versioned AG-02 MatchRun on the published PRD. */
export async function POST(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await requestMatchRerun(active.account.id, id);
    return matchingJsonResponse(result, result.deduplicated ? 200 : 202);
  } catch (error) {
    return matchingErrorResponse(error);
  }
}
