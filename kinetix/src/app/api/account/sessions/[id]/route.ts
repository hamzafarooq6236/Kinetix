import { requireSession } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";
import { revokeSessionById } from "@/server/session-service";

interface SessionRouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: Request, context: SessionRouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await revokeSessionById(active.account.id, id);

    return authJsonResponse(
      {
        revokedSessionId: result.revokedSessionId,
        revokedCurrent: result.revokedSessionId === active.session.id,
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
