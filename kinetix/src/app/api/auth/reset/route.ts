import { z } from "zod";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";
import { resetPassword } from "@/server/session-service";

const resetBodySchema = z
  .object({
    token: z.string(),
    newPassword: z.string().optional(),
    password: z.string().optional(),
  })
  .refine(
    (data) =>
      typeof data.newPassword === "string" || typeof data.password === "string",
    {
      message: "Token and new passphrase are required.",
    },
  );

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

  const parsed = resetBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Reset token and new passphrase are required.",
        },
      },
      { status: 400 },
    );
  }

  const nextPassword = parsed.data.newPassword ?? parsed.data.password ?? "";

  try {
    const result = await resetPassword(parsed.data.token, nextPassword);
    return authJsonResponse(
      {
        reset: true,
        accountId: result.accountId,
        passwordSetAt: result.passwordSetAt.toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
