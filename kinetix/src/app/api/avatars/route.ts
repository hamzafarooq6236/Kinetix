import { NextResponse } from "next/server";
import { AuthServiceError, requireSession } from "@/server/auth-service";
import {
  AVATAR_MAX_BYTES,
  AvatarServiceError,
  uploadAvatar,
} from "@/server/avatar-service";

export const runtime = "nodejs";

// Allow modest multipart envelope overhead above the 5 MB binary cap.
const MAX_MULTIPART_CONTENT_LENGTH = AVATAR_MAX_BYTES + 256 * 1024;

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    const active = await requireSession(request.headers);

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_MULTIPART_CONTENT_LENGTH
      ) {
        return jsonNoStore(
          {
            error: {
              code: "AVATAR_TOO_LARGE",
              message: "Avatar image must be 5 MB or smaller.",
            },
          },
          413,
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonNoStore(
        {
          error: {
            code: "INVALID_MULTIPART",
            message: "Upload must be sent as multipart/form-data with a file field.",
          },
        },
        400,
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return jsonNoStore(
        {
          error: {
            code: "AVATAR_MISSING",
            message: "Select a PNG or JPEG image file to upload.",
          },
        },
        400,
      );
    }

    if (file.size > AVATAR_MAX_BYTES) {
      return jsonNoStore(
        {
          error: {
            code: "AVATAR_TOO_LARGE",
            message: "Avatar image must be 5 MB or smaller.",
          },
        },
        413,
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadAvatar(active.account.id, {
      buffer,
      declaredMime: file.type,
      fileName: file.name,
    });

    return jsonNoStore(
      {
        avatarUrl: result.avatarUrl,
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
      },
      201,
    );
  } catch (error) {
    if (error instanceof AuthServiceError) {
      return jsonNoStore(
        { error: { code: error.code, message: error.message } },
        error.status,
      );
    }
    if (error instanceof AvatarServiceError) {
      return jsonNoStore(
        { error: { code: error.code, message: error.message } },
        error.status,
      );
    }
    return jsonNoStore(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Unable to upload avatar right now.",
        },
      },
      500,
    );
  }
}
