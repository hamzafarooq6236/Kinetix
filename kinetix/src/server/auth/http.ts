import "server-only";
import { NextResponse } from "next/server";
import { AuthServiceError } from "@/server/auth-service";

export function authJsonResponse(
  body: unknown,
  init: { status?: number; setCookies?: readonly string[] } = {},
): NextResponse {
  const response = NextResponse.json(body, {
    status: init.status ?? 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });

  if (init.setCookies) {
    for (const cookie of init.setCookies) {
      response.headers.append("set-cookie", cookie);
    }
  }

  return response;
}

export function authErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthServiceError) {
    const headers: Record<string, string> = {
      "Cache-Control": "no-store",
    };
    const retryAfterSeconds =
      error.retryAfterMs !== undefined
        ? Math.max(1, Math.ceil(error.retryAfterMs / 1000))
        : undefined;

    if (retryAfterSeconds !== undefined) {
      headers["Retry-After"] = String(retryAfterSeconds);
    }

    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
        },
      },
      { status: error.status, headers },
    );
  }

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected authentication error occurred.",
      },
    },
    {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
