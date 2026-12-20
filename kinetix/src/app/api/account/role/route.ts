import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthServiceError, requireSession } from "@/server/auth-service";
import {
  PassportServiceError,
  getAccountRoleState,
  switchActiveRole,
} from "@/server/passport-service";

export const runtime = "nodejs";

const switchRoleBodySchema = z
  .object({
    role: z.enum(["Client", "Freelancer"]),
  })
  .strict();

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function handleError(error: unknown): NextResponse {
  if (error instanceof AuthServiceError) {
    return jsonNoStore(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  if (error instanceof PassportServiceError) {
    return jsonNoStore(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  return jsonNoStore(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected role management error occurred.",
      },
    },
    500,
  );
}

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const state = await getAccountRoleState(active.account.id);
    return jsonNoStore(state, 200);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      400,
    );
  }

  const parsed = switchRoleBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        error: {
          code: "INVALID_ROLE",
          message: "Provide a valid target role (Client or Freelancer).",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const result = await switchActiveRole(active.account.id, parsed.data.role);
    return jsonNoStore(result, 200);
  } catch (error) {
    return handleError(error);
  }
}
