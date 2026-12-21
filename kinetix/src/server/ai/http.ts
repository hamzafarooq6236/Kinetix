import "server-only";
import { NextResponse } from "next/server";
import { AiServiceError } from "@/server/ai-service";
import { AuthServiceError } from "@/server/auth-service";

export function aiJsonResponse(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function aiErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthServiceError) {
    return aiJsonResponse({ error: { code: error.code, message: error.message } }, error.status);
  }
  if (error instanceof AiServiceError) {
    const retryAfterSeconds =
      error.retryAfterMs !== undefined ? Math.max(1, Math.ceil(error.retryAfterMs / 1000)) : undefined;
    const response = aiJsonResponse(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
        },
      },
      error.status,
    );
    if (retryAfterSeconds !== undefined) response.headers.set("Retry-After", String(retryAfterSeconds));
    return response;
  }
  return aiJsonResponse(
    { error: { code: "INTERNAL_ERROR", message: "An unexpected AI service error occurred." } },
    500,
  );
}
