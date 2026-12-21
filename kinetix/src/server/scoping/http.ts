import "server-only";
import { NextResponse } from "next/server";
import { AuthServiceError } from "@/server/auth-service";
import { ScopeScribeChatError } from "@/server/scopescribe-chat-service";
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
  if (error instanceof ScopingServiceError || error instanceof ScopeScribeChatError) {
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

/**
 * Parses an optional JSON body: empty body -> `{ ok: true, value: undefined }`,
 * valid JSON -> `{ ok: true, value }`, malformed non-empty body -> `{ ok: false }`.
 */
export async function readOptionalJsonBody(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const raw = await request.text();
  if (raw.trim().length === 0) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

export function invalidJsonResponse(): NextResponse {
  return scopingJsonResponse(
    { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
    400,
  );
}
