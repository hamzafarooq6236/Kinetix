import { z } from "zod";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";
import { requestPasswordReset } from "@/server/session-service";

const recoverBodySchema = z.object({
  email: z.string(),
});

const NEUTRAL_RECOVER_MESSAGE =
  "If an account matches that email address, a single-use password reset link has been sent.";

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 },
    );
  }

  const parsed = recoverBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_EMAIL",
          message: "Enter a valid email address.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await requestPasswordReset(parsed.data.email);
    return authJsonResponse(
      {
        accepted: result.accepted,
        message: NEUTRAL_RECOVER_MESSAGE,
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
