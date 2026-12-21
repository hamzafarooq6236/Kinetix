import { AiServiceError } from "@/server/ai-service";
import { aiErrorResponse } from "@/server/ai/http";
import { requireSession } from "@/server/auth-service";
import {
  getPrdReadiness,
  requestPrdClarityCheck,
} from "@/server/clarity-service";
import {
  scopingErrorResponse,
  scopingJsonResponse,
} from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Current CAP-01 readiness assessment & 20-item checklist state for the owned project. */
export async function GET(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const readiness = await getPrdReadiness(id, { accountId: active.account.id });
    return scopingJsonResponse(readiness, 200);
  } catch (error) {
    return scopingErrorResponse(error);
  }
}

/** Triggers or retries a CAP-01 scope clarity check for the owned project's adopted draft. */
export async function POST(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await requestPrdClarityCheck(active.account.id, id);
    const status = result.queued ? 202 : 200;
    return scopingJsonResponse(result, status);
  } catch (error) {
    if (error instanceof AiServiceError) return aiErrorResponse(error);
    return scopingErrorResponse(error);
  }
}
