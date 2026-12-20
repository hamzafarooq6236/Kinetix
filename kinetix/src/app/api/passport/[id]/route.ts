import { NextResponse } from "next/server";
import { getPublicPassport } from "@/server/passport-service";

export const runtime = "nodejs";

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const passport = await getPublicPassport(id);
    if (!passport) {
      return jsonNoStore(
        {
          error: {
            code: "PASSPORT_NOT_FOUND",
            message: "Public Reputation Passport not found.",
          },
        },
        404,
      );
    }
    return jsonNoStore(passport, 200);
  } catch {
    return jsonNoStore(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Unable to load Reputation Passport.",
        },
      },
      500,
    );
  }
}
