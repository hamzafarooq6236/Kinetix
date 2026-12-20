import { requireSession, resendConfirmationEmail } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";

export async function POST(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const result = await resendConfirmationEmail(active.account.id);
    return authJsonResponse(
      {
        alreadyVerified: result.alreadyVerified,
        sent: !result.alreadyVerified,
        ...(result.expiresAt
          ? { expiresAt: result.expiresAt.toISOString() }
          : {}),
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
