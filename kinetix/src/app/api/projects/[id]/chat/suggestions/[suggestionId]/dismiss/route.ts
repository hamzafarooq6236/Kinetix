import { requireSession } from "@/server/auth-service";
import { dismissScopeScribeSuggestion } from "@/server/scopescribe-chat-service";
import { scopingErrorResponse, scopingJsonResponse } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; suggestionId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id, suggestionId } = await context.params;
    return scopingJsonResponse(
      await dismissScopeScribeSuggestion(active.account.id, id, suggestionId),
      200,
    );
  } catch (error) {
    return scopingErrorResponse(error);
  }
}
