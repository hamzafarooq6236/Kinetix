import { requireSession } from "@/server/auth-service";
import {
  getScopeScribeConversation,
  sendScopeScribeMessage,
} from "@/server/scopescribe-chat-service";
import {
  invalidJsonResponse,
  readJsonBody,
  scopingErrorResponse,
  scopingJsonResponse,
} from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    return scopingJsonResponse(
      await getScopeScribeConversation(active.account.id, id),
      200,
    );
  } catch (error) {
    return scopingErrorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  const body = await readJsonBody(request);
  if (body === undefined) return invalidJsonResponse();
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await sendScopeScribeMessage(active.account.id, id, body);
    return scopingJsonResponse(result, result.deduplicated ? 200 : 201);
  } catch (error) {
    return scopingErrorResponse(error);
  }
}
