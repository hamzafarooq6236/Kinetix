import { NextResponse } from "next/server";
import { AuthServiceError, getCurrentSession } from "@/server/auth-service";
import {
  AvatarServiceError,
  getAuthorizedAvatarStream,
} from "@/server/avatar-service";

export const runtime = "nodejs";

function errorJson(code: string, message: string, status: number): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> },
) {
  try {
    const active = await getCurrentSession(request.headers);
    const { accountId } = await context.params;
    const avatar = await getAuthorizedAvatarStream(
      active?.account.id ?? null,
      accountId,
      { signal: request.signal },
    );

    const headers = new Headers({
      "Content-Type": avatar.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    });

    if (avatar.contentLength !== null) {
      headers.set("Content-Length", String(avatar.contentLength));
    }

    return new Response(avatar.stream, { status: 200, headers });
  } catch (error) {
    if (error instanceof AuthServiceError) {
      return errorJson(error.code, error.message, error.status);
    }
    if (error instanceof AvatarServiceError) {
      return errorJson(error.code, error.message, error.status);
    }
    return errorJson("INTERNAL_ERROR", "Unable to load avatar.", 500);
  }
}
