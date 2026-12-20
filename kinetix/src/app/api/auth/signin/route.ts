import { z } from "zod";
import { signInAccount } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";

const signInBodySchema = z.object({
  email: z.string(),
  password: z.string(),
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

  const parsed = signInBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return authJsonResponse(
      {
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        },
      },
      { status: 401 },
    );
  }

  try {
    const result = await signInAccount(parsed.data, request.headers);
    const redirectTo = result.account.isAdmin ? "/admin/queue" : "/dashboard";
    return authJsonResponse(
      {
        account: result.account,
        redirectTo,
      },
      { status: 200, setCookies: result.setCookies },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
