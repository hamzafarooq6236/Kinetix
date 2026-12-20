import { signOutAccount } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";

export async function POST(request: Request) {
  try {
    const result = await signOutAccount(request.headers);
    return authJsonResponse(
      { ok: true },
      { status: 200, setCookies: result.setCookies },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
