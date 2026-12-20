import { NextResponse } from "next/server";
import { requireAdminSession } from "@/server/admin-service";
import { adminErrorResponse, parseAuditQueryParams } from "@/server/admin/http";
import { exportAuditLogCsv } from "@/server/audit-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await requireAdminSession(request.headers);
    const params = parseAuditQueryParams(new URL(request.url));

    const result = await exportAuditLogCsv({
      adminId: session.account.id,
      purpose: params.purpose,
      action: params.action,
      targetType: params.targetType,
      from: params.from,
      to: params.to,
      limit: params.limit,
    });

    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Audit-Event-Id": result.auditEventId,
      },
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
