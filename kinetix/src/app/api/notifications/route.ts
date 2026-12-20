import { z } from "zod";
import { requireSession } from "@/server/auth-service";
import {
  listAccountNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/server/notification-service";
import {
  verificationErrorResponse,
  verificationJsonResponse,
} from "@/server/verification/http";

export const runtime = "nodejs";

const patchBodySchema = z.union([
  z.object({ notificationId: z.string().min(1) }).strict(),
  z.object({ markAllRead: z.literal(true) }).strict(),
]);

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get("unreadOnly") === "true";
    const rawLimit = url.searchParams.get("limit");
    const limit =
      rawLimit && Number.isFinite(Number(rawLimit))
        ? Number(rawLimit)
        : undefined;

    const result = await listAccountNotifications(active.account.id, {
      limit,
      unreadOnly,
    });
    return verificationJsonResponse(result, 200);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return verificationJsonResponse(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      400,
    );
  }

  const parsed = patchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return verificationJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Provide either notificationId or markAllRead: true.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    if ("markAllRead" in parsed.data) {
      const result = await markAllNotificationsRead(active.account.id);
      return verificationJsonResponse(result, 200);
    }
    const notification = await markNotificationRead(
      active.account.id,
      parsed.data.notificationId,
    );
    return verificationJsonResponse({ notification }, 200);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
