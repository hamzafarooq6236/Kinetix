import "server-only";
import { NextResponse } from "next/server";
import { AuthServiceError } from "@/server/auth-service";
import { NotificationServiceError } from "@/server/notification-service";
import { VerificationServiceError } from "@/server/verification-service";

export function verificationJsonResponse(
  body: unknown,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function verificationErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthServiceError) {
    return verificationJsonResponse(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  if (error instanceof VerificationServiceError) {
    return verificationJsonResponse(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  if (error instanceof NotificationServiceError) {
    return verificationJsonResponse(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  return verificationJsonResponse(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected verification error occurred.",
      },
    },
    500,
  );
}
