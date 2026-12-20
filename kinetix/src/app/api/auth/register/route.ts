import { z } from "zod";
import { registerAccount } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";

const registerBodySchema = z.object({
  email: z.string(),
  password: z.string(),
  displayName: z.string(),
  role: z.string(),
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

  const parsed = registerBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Email, display name, passphrase, and role are required.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await registerAccount(parsed.data);
    return authJsonResponse(
      {
        account: result.account,
        roleProfileStatus: result.roleProfileStatus,
        confirmationSent: true,
      },
      { status: 201 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
