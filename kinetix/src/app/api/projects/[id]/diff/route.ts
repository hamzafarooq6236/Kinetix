import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth-service";
import {
  scopingErrorResponse,
  scopingJsonResponse,
} from "@/server/scoping/http";
import { comparePrdVersions } from "@/server/scoping-service";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function versionParam(value: string | null): number | null {
  if (value === null || !/^[1-9]\d{0,5}$/.test(value)) return null;
  return Number(value);
}

/** GET /api/projects/:id/diff?from=1&to=2 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const from = versionParam(request.nextUrl.searchParams.get("from"));
    const to = versionParam(request.nextUrl.searchParams.get("to"));
    if (from === null || to === null) {
      return scopingJsonResponse(
        {
          error: {
            code: "INVALID_INPUT",
            message: "Provide version numbers as ?from=1&to=2.",
          },
        },
        400,
      );
    }
    return scopingJsonResponse(
      await comparePrdVersions(active.account.id, id, from, to),
      200,
    );
  } catch (error) {
    return scopingErrorResponse(error);
  }
}
