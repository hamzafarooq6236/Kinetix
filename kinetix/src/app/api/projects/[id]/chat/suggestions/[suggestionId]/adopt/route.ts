import { requireSession } from "@/server/auth-service";
import { adoptScopeScribeSuggestion } from "@/server/scopescribe-chat-service";
import {
  invalidJsonResponse,
  readOptionalJsonBody,
  scopingErrorResponse,
  scopingJsonResponse,
} from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; suggestionId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const parsedBody = await readOptionalJsonBody(request);
  if (!parsedBody.ok) return invalidJsonResponse();
  try {
    const active = await requireSession(request.headers);
    const { id, suggestionId } = await context.params;
    return scopingJsonResponse(
      await adoptScopeScribeSuggestion(active.account.id, id, suggestionId, parsedBody.value),
      200,
    );
  } catch (error) {
    return scopingErrorResponse(error);
  }
}
