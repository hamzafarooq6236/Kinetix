import { requireSession } from "@/server/auth-service";
import { retryScopeScribeTurn } from "@/server/scopescribe-chat-service";
import { scopingErrorResponse, scopingJsonResponse } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; turnId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id, turnId } = await context.params;
    return scopingJsonResponse(
      await retryScopeScribeTurn(active.account.id, id, turnId),
      200,
    );
  } catch (error) {
    return scopingErrorResponse(error);
  }
}
