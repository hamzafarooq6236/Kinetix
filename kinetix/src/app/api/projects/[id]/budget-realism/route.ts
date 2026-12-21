import { NextResponse } from "next/server";
import { AiServiceError } from "@/server/ai-service";
import { aiErrorResponse } from "@/server/ai/http";
import { requireSession } from "@/server/auth-service";
import {
  BudgetRealismServiceError,
  getBudgetRealism,
  requestBudgetRealismCheck,
} from "@/server/budget-realism-service";
import { scopingErrorResponse, scopingJsonResponse } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function budgetRealismErrorResponse(error: unknown): NextResponse {
  if (error instanceof BudgetRealismServiceError) {
    return scopingJsonResponse(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.gateCode ? { gateCode: error.gateCode } : {}),
        },
      },
      error.status,
    );
  }
  if (error instanceof AiServiceError) {
    return aiErrorResponse(error);
  }
  return scopingErrorResponse(error);
}

/** Returns the latest CAP-02 budget realism assessment (and staleness) for an owned project. */
export async function GET(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const url = new URL(request.url);
    const prdVersionId = url.searchParams.get("prdVersionId") ?? undefined;
    const assessment = await getBudgetRealism(id, {
      accountId: active.account.id,
      prdVersionId,
    });
    return scopingJsonResponse(assessment, 200);
  } catch (error) {
    return budgetRealismErrorResponse(error);
  }
}

/** Triggers or retries a CAP-02 budget realism check on the owned project's adopted draft. */
export async function POST(request: Request, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await requestBudgetRealismCheck(active.account.id, id);
    const httpStatus = result.status === "Pending" && !result.deduplicated ? 202 : 200;
    return scopingJsonResponse(result, httpStatus);
  } catch (error) {
    return budgetRealismErrorResponse(error);
  }
}
