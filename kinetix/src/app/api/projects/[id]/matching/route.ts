import { requireSession } from "@/server/auth-service";
import { getTalentDossier } from "@/server/matching-service";
import { matchingErrorResponse, matchingJsonResponse } from "@/server/matching/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Talent Dossier for the owning Client: latest ranking, run history, decisions and invitations. */
export async function GET(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    return matchingJsonResponse(await getTalentDossier(active.account.id, id));
  } catch (error) {
    return matchingErrorResponse(error);
  }
}
