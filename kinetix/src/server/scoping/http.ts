import "server-only";
import { NextResponse } from "next/server";
import { AuthServiceError } from "@/server/auth-service";
import { ScopingServiceError } from "@/server/scoping-service";

export function scopingJsonResponse(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function scopingErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthServiceError) {
    return scopingJsonResponse(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  if (error instanceof ScopingServiceError) {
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
  return scopingJsonResponse(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected project error occurred.",
      },
    },
    500,
  );
}

/** Parses a JSON body, returning `undefined` when the body is not valid JSON. */
export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export function invalidJsonResponse(): NextResponse {
  return scopingJsonResponse(
    { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
    400,
  );
}
