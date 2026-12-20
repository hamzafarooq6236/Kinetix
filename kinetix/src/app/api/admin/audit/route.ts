import { NextResponse } from "next/server";
import { requireAdminSession } from "@/server/admin-service";
import { adminErrorResponse, parseAuditQueryParams } from "@/server/admin/http";
import { queryAuditLog } from "@/server/audit-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await requireAdminSession(request.headers);
    const params = parseAuditQueryParams(new URL(request.url));

    const result = await queryAuditLog({
      adminId: session.account.id,
      purpose: params.purpose,
      action: params.action,
      targetType: params.targetType,
      from: params.from,
      to: params.to,
      limit: params.limit,
    });

    return NextResponse.json(
      {
        purpose: result.purpose,
        auditEventId: result.auditEventId,
        events: result.events.map((event) => ({
          ...event,
          at: event.at.toISOString(),
        })),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    return adminErrorResponse(error);
  }
}
