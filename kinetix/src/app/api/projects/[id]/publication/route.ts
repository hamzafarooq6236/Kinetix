import { requireSession } from "@/server/auth-service";
import {
  publicationErrorResponse,
  publicationJsonResponse,
} from "@/server/publication/http";
import { getProjectPublicationState } from "@/server/publication-service";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Current PRD publication state, prerequisites, and latest CAP-07 screening for the owning Client. */
export async function GET(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const state = await getProjectPublicationState(id, {
      accountId: active.account.id,
    });
    return publicationJsonResponse(state, 200);
  } catch (error) {
    return publicationErrorResponse(error);
  }
}
