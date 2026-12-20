import { z } from "zod";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";
import { confirmEmailChange } from "@/server/session-service";

const confirmEmailChangeBodySchema = z.object({
  token: z.string(),
});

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

  const parsed = confirmEmailChangeBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_TOKEN",
          message: "Email change confirmation token is required.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await confirmEmailChange(parsed.data.token);
    return authJsonResponse(
      {
        confirmed: true,
        accountId: result.accountId,
        previousEmail: result.previousEmail,
        email: result.email,
        emailConfirmedAt: result.emailConfirmedAt.toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
