import { z } from "zod";
import { confirmEmail } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";

const confirmBodySchema = z.object({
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

  const parsed = confirmBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_TOKEN",
          message: "Confirmation token is required.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await confirmEmail(parsed.data.token);
    return authJsonResponse(
      {
        confirmed: true,
        accountId: result.accountId,
        email: result.email,
        emailConfirmedAt: result.emailConfirmedAt.toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
