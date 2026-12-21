import { NextResponse } from "next/server";
import { getAiMonitorSnapshot } from "@/server/ai-admin-service";
import { requireAdminSession } from "@/server/admin-service";
import { adminErrorResponse } from "@/server/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recent AI jobs + this month's status counts (polling fallback for the live monitor). */
export async function GET(request: Request) {
  try {
    const session = await requireAdminSession(request.headers);
    const snapshot = await getAiMonitorSnapshot(session.account.id);
    return NextResponse.json(snapshot, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
