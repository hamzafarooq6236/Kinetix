import { requireSession } from "@/server/auth-service";
import { inviteMatchCandidate } from "@/server/matching-service";
import { matchingErrorResponse, matchingJsonResponse } from "@/server/matching/http";
import { invalidJsonResponse, readJsonBody } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; accountId: string }> };

/** "Invite more": invites a ranked candidate from the latest run. Never awards a contract. */
export async function POST(request: Request, context: RouteContext) {
  const body = await readJsonBody(request);
  if (body === undefined) return invalidJsonResponse();
  try {
    const active = await requireSession(request.headers);
    const { id, accountId } = await context.params;
    return matchingJsonResponse(await inviteMatchCandidate(active.account.id, id, accountId, body), 201);
  } catch (error) {
    return matchingErrorResponse(error);
  }
}
