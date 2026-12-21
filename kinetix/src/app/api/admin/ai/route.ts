import { NextResponse } from "next/server";
import { getAiRegistry } from "@/server/ai-admin-service";
import { requireAdminSession } from "@/server/admin-service";
import { adminErrorResponse } from "@/server/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin AI registry: all 12 functions, active versions, `.env` drift, metrics and budget. */
export async function GET(request: Request) {
  try {
    const session = await requireAdminSession(request.headers);
    const registry = await getAiRegistry(session.account.id);
    return NextResponse.json({ registry }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
