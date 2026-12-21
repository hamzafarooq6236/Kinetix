import { NextResponse } from "next/server";
import { z } from "zod";
import { createAiConfigVersion, listAiConfigHistory } from "@/server/ai-admin-service";
import { requireAdminSession } from "@/server/admin-service";
import { adminErrorResponse } from "@/server/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const editBody = z
  .object({
    model: z.string().max(200).optional(),
    instructions: z.string().max(20_000).optional(),
    threshold: z.number().optional(),
    reason: z.string().max(2000),
    expectedVersion: z.number().int().positive().optional(),
  })
  .strict();

type RouteContext = { params: Promise<{ id: string }> };

/** Version history for one function (newest first). */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await requireAdminSession(request.headers);
    const { id } = await context.params;
    const versions = await listAiConfigHistory(session.account.id, id);
    return NextResponse.json({ versions }, { status: 200, headers: NO_STORE });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

/** Appends a new AiConfigVersion (never edits in place); a reason is mandatory. */
export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await requireAdminSession(request.headers);
    const { id } = await context.params;
    const parsed = editBody.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "INVALID_CONFIG", message: "Send model, instructions or threshold with a reason." } },
        { status: 400, headers: NO_STORE },
      );
    }
    const result = await createAiConfigVersion({ adminId: session.account.id, functionId: id, ...parsed.data });
    return NextResponse.json(result, { status: 201, headers: NO_STORE });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
