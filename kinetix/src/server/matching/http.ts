import "server-only";
import { NextResponse } from "next/server";
import { AiServiceError } from "@/server/ai-service";
import { aiErrorResponse } from "@/server/ai/http";
import { AuthServiceError } from "@/server/auth-service";
import { MatchingServiceError } from "@/server/matching-service";

export function matchingJsonResponse(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function matchingErrorResponse(error: unknown): NextResponse {
  if (error instanceof AiServiceError) return aiErrorResponse(error);
  if (error instanceof AuthServiceError || error instanceof MatchingServiceError) {
    return matchingJsonResponse({ error: { code: error.code, message: error.message } }, error.status);
  }
  return matchingJsonResponse(
    { error: { code: "INTERNAL_ERROR", message: "An unexpected matching error occurred." } },
    500,
  );
}
