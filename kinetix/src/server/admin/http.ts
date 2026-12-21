import "server-only";
import { NextResponse } from "next/server";
import { AiAdminServiceError } from "@/server/ai-admin-service";
import { AuditServiceError } from "@/server/audit-service";
import { authErrorResponse } from "@/server/auth/http";

export interface ParsedAuditQueryParams {
  purpose: string;
  action?: string;
  targetType?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export function parseAuditQueryParams(url: URL): ParsedAuditQueryParams {
  const purpose = url.searchParams.get("purpose") ?? "";
  const action = url.searchParams.get("action") ?? undefined;
  const targetType = url.searchParams.get("targetType") ?? undefined;
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;

  const rawLimit = url.searchParams.get("limit");
  let limit: number | undefined;
  if (rawLimit !== null && rawLimit.trim().length > 0) {
    const parsed = Number(rawLimit);
    limit = Number.isFinite(parsed) ? parsed : Number.NaN;
  }

  return {
    purpose,
    action,
    targetType,
    from,
    to,
    limit,
  };
}

export function adminErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuditServiceError || error instanceof AiAdminServiceError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      {
        status: error.status,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  return authErrorResponse(error);
}
