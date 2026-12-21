import { requireSession } from "@/server/auth-service";
import {
  publicationErrorResponse,
  publicationJsonResponse,
} from "@/server/publication/http";
import { submitPrdForPublication } from "@/server/publication-service";
import { invalidJsonResponse, readJsonBody } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Submits the Client's acknowledged latest saved PRD version for CAP-07 screening and publication. */
export async function POST(request: Request, context: RouteContext) {
  const body = await readJsonBody(request);
  if (body === undefined) return invalidJsonResponse();

  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await submitPrdForPublication(active.account.id, id, body);
    const status = result.queued ? 202 : 200;
    return publicationJsonResponse(result, status);
  } catch (error) {
    return publicationErrorResponse(error);
  }
}
