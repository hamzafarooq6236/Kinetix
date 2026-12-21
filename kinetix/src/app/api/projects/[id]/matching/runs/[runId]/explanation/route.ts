import { requireSession } from "@/server/auth-service";
import { retryMatchExplanation } from "@/server/matching-service";
import { matchingErrorResponse, matchingJsonResponse } from "@/server/matching/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; runId: string }> };

/** Retries a failed CAP-03 explanation for a completed run (scores never change). */
export async function POST(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id, runId } = await context.params;
    return matchingJsonResponse(await retryMatchExplanation(active.account.id, id, runId), 202);
  } catch (error) {
    return matchingErrorResponse(error);
  }
}
