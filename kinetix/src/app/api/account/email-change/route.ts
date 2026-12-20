import { z } from "zod";
import { requireSession } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";
import { requestEmailChange } from "@/server/session-service";

const emailChangeBodySchema = z.object({
  newEmail: z.string(),
  currentPassword: z.string(),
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

  const parsed = emailChangeBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "New email address and current passphrase are required.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const active = await requireSession(request.headers);
    const result = await requestEmailChange(
      active.account.id,
      parsed.data.newEmail,
      parsed.data.currentPassword,
    );

    return authJsonResponse(
      {
        requested: true,
        pendingEmail: result.pendingEmail,
        expiresAt: result.expiresAt.toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
