import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/infra/db";

export type NotificationDbClient = Pick<Prisma.TransactionClient, "notification">;

export type NotificationServiceErrorCode = "NOTIFICATION_NOT_FOUND";

export class NotificationServiceError extends Error {
  readonly code: NotificationServiceErrorCode;
  readonly status: number;

  constructor(
    code: NotificationServiceErrorCode,
    status: number,
    message: string,
  ) {
    super(message);
    this.name = "NotificationServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface CreateNotificationInput {
  accountId: string;
  title: string;
  body: string;
  link?: string | null;
}

export interface NotificationDto {
  id: string;
  accountId: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface ListNotificationsResult {
  notifications: NotificationDto[];
  unreadCount: number;
}

function toNotificationDto(row: {
  id: string;
  accountId: string;
  title: string;
  body: string;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationDto {
  return {
    id: row.id,
    accountId: row.accountId,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createNotification(
  input: CreateNotificationInput,
  tx: NotificationDbClient = db,
): Promise<NotificationDto> {
  const created = await tx.notification.create({
    data: {
      accountId: input.accountId,
      title: input.title.trim().slice(0, 160),
      body: input.body.trim().slice(0, 1000),
      link: input.link ?? null,
    },
  });

  return toNotificationDto(created);
}

export async function listAccountNotifications(
  accountId: string,
  opts?: { limit?: number; unreadOnly?: boolean },
): Promise<ListNotificationsResult> {
  const limit = Math.max(1, Math.min(100, Math.floor(opts?.limit ?? 30)));
  const where: Prisma.NotificationWhereInput = {
    accountId,
    ...(opts?.unreadOnly ? { readAt: null } : {}),
  };

  const [rows, unreadCount] = await Promise.all([
    db.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    }),
    db.notification.count({
      where: { accountId, readAt: null },
    }),
  ]);

  return {
    notifications: rows.map(toNotificationDto),
    unreadCount,
  };
}

export async function markNotificationRead(
  accountId: string,
  notificationId: string,
): Promise<NotificationDto> {
  const existing = await db.notification.findFirst({
    where: { id: notificationId, accountId },
  });

  if (!existing) {
    throw new NotificationServiceError(
      "NOTIFICATION_NOT_FOUND",
      404,
      "Notification not found.",
    );
  }

  if (existing.readAt) {
    return toNotificationDto(existing);
  }

  const updated = await db.notification.update({
    where: { id: existing.id },
    data: { readAt: new Date() },
  });

  return toNotificationDto(updated);
}

export async function markAllNotificationsRead(
  accountId: string,
): Promise<{ updatedCount: number }> {
  const result = await db.notification.updateMany({
    where: { accountId, readAt: null },
    data: { readAt: new Date() },
  });

  return { updatedCount: result.count };
}
