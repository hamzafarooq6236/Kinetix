import "server-only";
import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { fileTypeFromBuffer } from "file-type";
import { db } from "@/server/infra/db";
import { getEnv } from "@/server/infra/env";
import { ensureBuckets, getS3Client } from "@/server/infra/storage";

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_AVATAR_MIMES = new Map<string, "png" | "jpg">([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
]);

export type AvatarServiceErrorCode =
  | "AVATAR_EMPTY"
  | "AVATAR_TOO_LARGE"
  | "INVALID_AVATAR_TYPE"
  | "AVATAR_MIME_MISMATCH"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "STORAGE_ERROR";

export class AvatarServiceError extends Error {
  readonly code: AvatarServiceErrorCode;
  readonly status: number;

  constructor(code: AvatarServiceErrorCode, status: number, message: string) {
    super(message);
    this.name = "AvatarServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface UploadAvatarInput {
  buffer: Buffer | Uint8Array;
  declaredMime?: string | null;
  fileName?: string | null;
}

export interface UploadAvatarResult {
  avatarUrl: string;
  avatarStorageKey: string;
  mimeType: "image/png" | "image/jpeg";
  sizeBytes: number;
}

export interface AuthorizedAvatarStreamResult {
  stream: ReadableStream<Uint8Array>;
  mimeType: "image/png" | "image/jpeg";
  contentLength: number | null;
}

function normalizeDeclaredMime(raw: string | null | undefined): string | null {
  const cleaned = (raw ?? "").trim().toLowerCase();
  if (!cleaned || cleaned === "application/octet-stream") {
    return null;
  }
  if (cleaned === "image/jpg") {
    return "image/jpeg";
  }
  return cleaned;
}

function mimeFromStorageKey(storageKey: string): "image/png" | "image/jpeg" {
  if (storageKey.endsWith(".png")) {
    return "image/png";
  }
  return "image/jpeg";
}

function isS3NotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.name === "NoSuchKey" ||
    err.name === "NotFound" ||
    err.Code === "NoSuchKey" ||
    err.$metadata?.httpStatusCode === 404
  );
}

/**
 * Verifies PNG/JPEG magic bytes via file-type (never trusting filename or MIME header),
 * enforces <= 5 MB, stores in SeaweedFS `kinetix-avatars` under a random key, and persists on Account.
 */
export async function uploadAvatar(
  accountId: string,
  input: UploadAvatarInput,
): Promise<UploadAvatarResult> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: { id: true, status: true, avatarStorageKey: true },
  });

  if (!account) {
    throw new AvatarServiceError("NOT_FOUND", 404, "Account not found.");
  }
  if (account.status !== "Active") {
    throw new AvatarServiceError(
      "FORBIDDEN",
      403,
      "Suspended accounts cannot upload profile avatars.",
    );
  }

  const buf = Buffer.isBuffer(input.buffer)
    ? input.buffer
    : Buffer.from(input.buffer);

  if (buf.byteLength === 0) {
    throw new AvatarServiceError(
      "AVATAR_EMPTY",
      400,
      "Uploaded avatar file is empty.",
    );
  }
  if (buf.byteLength > AVATAR_MAX_BYTES) {
    throw new AvatarServiceError(
      "AVATAR_TOO_LARGE",
      413,
      "Avatar image must be 5 MB or smaller.",
    );
  }

  const detected = await fileTypeFromBuffer(buf);
  const ext = detected ? ALLOWED_AVATAR_MIMES.get(detected.mime) : undefined;
  if (!detected || !ext) {
    throw new AvatarServiceError(
      "INVALID_AVATAR_TYPE",
      400,
      "Only valid PNG or JPEG images are allowed for profile avatars.",
    );
  }

  const declared = normalizeDeclaredMime(input.declaredMime);
  if (declared && declared !== detected.mime) {
    throw new AvatarServiceError(
      "AVATAR_MIME_MISMATCH",
      400,
      "Uploaded image contents do not match the declared file type.",
    );
  }

  const mimeType = detected.mime as "image/png" | "image/jpeg";
  const storageKey = `avatars/${accountId}/${randomUUID()}.${ext}`;
  const avatarUrl = `/api/avatars/${accountId}`;
  const bucket = getEnv().S3_BUCKET_AVATARS;

  await ensureBuckets();
  const s3 = getS3Client();

  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: buf,
        ContentType: mimeType,
        ContentLength: buf.byteLength,
      }),
    );
  } catch (error) {
    throw new AvatarServiceError(
      "STORAGE_ERROR",
      502,
      error instanceof Error
        ? `Failed to store avatar: ${error.message}`
        : "Failed to store avatar in object storage.",
    );
  }

  await db.account.update({
    where: { id: accountId },
    data: {
      avatarStorageKey: storageKey,
      avatarUrl,
    },
  });

  // Best-effort cleanup of replaced avatar object
  if (account.avatarStorageKey && account.avatarStorageKey !== storageKey) {
    await s3
      .send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: account.avatarStorageKey,
        }),
      )
      .catch(() => {});
  }

  return {
    avatarUrl,
    avatarStorageKey: storageKey,
    mimeType,
    sizeBytes: buf.byteLength,
  };
}

/**
 * Authorizes a viewer and streams the target account's avatar from SeaweedFS S3.
 * - Unauthenticated viewers may ONLY view avatars of Active non-admin Freelancers (public Passport holders).
 * - Owners and Admins may view at any time; other Active users may view avatars of Active marketplace profiles.
 */
export async function getAuthorizedAvatarStream(
  viewerAccountId: string | null | undefined,
  targetAccountId: string,
  opts?: { signal?: AbortSignal },
): Promise<AuthorizedAvatarStreamResult> {
  const target = await db.account.findUnique({
    where: { id: targetAccountId },
    select: {
      id: true,
      status: true,
      isAdmin: true,
      avatarStorageKey: true,
      clientProfile: { select: { status: true } },
      freelancerProfile: { select: { status: true } },
    },
  });

  const isTargetPublicFreelancer = Boolean(
    target &&
      target.status === "Active" &&
      !target.isAdmin &&
      target.freelancerProfile?.status === "Active",
  );

  if (!viewerAccountId) {
    if (!isTargetPublicFreelancer) {
      throw new AvatarServiceError(
        "UNAUTHORIZED",
        401,
        "Authentication required to view avatars.",
      );
    }
    if (!target?.avatarStorageKey) {
      throw new AvatarServiceError("NOT_FOUND", 404, "Avatar not found.");
    }
  } else {
    const viewer = await db.account.findUnique({
      where: { id: viewerAccountId },
      select: { id: true, status: true, isAdmin: true },
    });

    if (!viewer || viewer.status !== "Active") {
      throw new AvatarServiceError(
        "UNAUTHORIZED",
        401,
        "An active authenticated session is required.",
      );
    }

    if (!target || !target.avatarStorageKey) {
      throw new AvatarServiceError("NOT_FOUND", 404, "Avatar not found.");
    }

    const isOwner = viewer.id === target.id;
    const isAdmin = viewer.isAdmin;
    const isTargetActiveParticipant =
      target.status === "Active" &&
      !target.isAdmin &&
      (target.clientProfile?.status === "Active" ||
        target.freelancerProfile?.status === "Active");

    if (!isOwner && !isAdmin && !isTargetActiveParticipant) {
      throw new AvatarServiceError(
        "FORBIDDEN",
        403,
        "You are not authorized to view this avatar.",
      );
    }
  }

  const avatarStorageKey = target!.avatarStorageKey!;

  const s3 = getS3Client();
  const bucket = getEnv().S3_BUCKET_AVATARS;

  let obj;
  try {
    obj = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: avatarStorageKey,
      }),
      opts?.signal ? { abortSignal: opts.signal } : undefined,
    );
  } catch (error) {
    if (isS3NotFoundError(error)) {
      throw new AvatarServiceError("NOT_FOUND", 404, "Avatar not found.");
    }
    throw new AvatarServiceError(
      "STORAGE_ERROR",
      502,
      "Unable to retrieve avatar from object storage.",
    );
  }

  if (!obj.Body) {
    throw new AvatarServiceError("NOT_FOUND", 404, "Avatar object is empty.");
  }

  return {
    stream: obj.Body.transformToWebStream(),
    mimeType: mimeFromStorageKey(avatarStorageKey),
    contentLength:
      typeof obj.ContentLength === "number" ? obj.ContentLength : null,
  };
}
