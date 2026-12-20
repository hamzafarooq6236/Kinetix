import { requireSession } from "@/server/auth-service";
import { authErrorResponse, authJsonResponse } from "@/server/auth/http";
import {
  listActiveSessions,
  revokeOtherSessions,
} from "@/server/session-service";

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const sessions = await listActiveSessions(
      active.account.id,
      active.session.id,
    );

    return authJsonResponse(
      {
        sessions: sessions.map((session) => ({
          id: session.id,
          createdAt: session.createdAt.toISOString(),
          updatedAt: session.updatedAt.toISOString(),
          expiresAt: session.expiresAt.toISOString(),
          ipAddress: session.ipAddress,
          userAgent: session.userAgent,
          isCurrent: session.isCurrent,
        })),
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const result = await revokeOtherSessions(
      active.account.id,
      active.session.id,
    );

    return authJsonResponse(
      {
        revokedCount: result.revokedCount,
      },
      { status: 200 },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
