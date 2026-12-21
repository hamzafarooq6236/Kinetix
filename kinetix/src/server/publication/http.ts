import "server-only";
import { NextResponse } from "next/server";
import { AiServiceError } from "@/server/ai-service";
import { aiErrorResponse } from "@/server/ai/http";
import { AuthServiceError } from "@/server/auth-service";
import { PublicationServiceError } from "@/server/publication-service";
import { ScopingServiceError } from "@/server/scoping-service";

export function publicationJsonResponse(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function publicationErrorResponse(error: unknown): NextResponse {
  if (error instanceof AiServiceError) {
    return aiErrorResponse(error);
  }
  if (error instanceof AuthServiceError) {
    return publicationJsonResponse(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  if (error instanceof PublicationServiceError) {
    return publicationJsonResponse(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.gateCode ? { gateCode: error.gateCode } : {}),
          ...(error.failures ? { failures: error.failures } : {}),
        },
      },
      error.status,
    );
  }
  if (error instanceof ScopingServiceError) {
    return publicationJsonResponse(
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
  return publicationJsonResponse(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected publication error occurred.",
      },
    },
    500,
  );
}
