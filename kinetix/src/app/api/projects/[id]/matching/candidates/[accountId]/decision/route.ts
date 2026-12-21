import { requireSession } from "@/server/auth-service";
import { decideMatchCandidate } from "@/server/matching-service";
import { matchingErrorResponse, matchingJsonResponse } from "@/server/matching/http";
import { invalidJsonResponse, readJsonBody } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; accountId: string }> };

/** Shortlist or reject a ranked candidate with optional feedback. */
export async function POST(request: Request, context: RouteContext) {
  const body = await readJsonBody(request);
  if (body === undefined) return invalidJsonResponse();
  try {
    const active = await requireSession(request.headers);
    const { id, accountId } = await context.params;
    return matchingJsonResponse(await decideMatchCandidate(active.account.id, id, accountId, body));
  } catch (error) {
    return matchingErrorResponse(error);
  }
}
