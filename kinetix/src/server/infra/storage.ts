import {
  CreateBucketCommand,
  HeadBucketCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { StorageHealthResult } from "@/server/rules/infra";
import { getEnv } from "./env";

const globalForS3 = globalThis as typeof globalThis & {
  __kinetixS3?: S3Client;
};

export function getS3Client(): S3Client {
  if (!globalForS3.__kinetixS3) {
    const env = getEnv();
    globalForS3.__kinetixS3 = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return globalForS3.__kinetixS3;
}

export function getRequiredBuckets(): string[] {
  const env = getEnv();
  return Array.from(new Set([env.S3_BUCKET_AVATARS, env.S3_BUCKET_EVIDENCE]));
}

function isBucketMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.name === "NotFound" ||
    err.name === "NoSuchBucket" ||
    err.Code === "NoSuchBucket" ||
    err.$metadata?.httpStatusCode === 404
  );
}

function isBucketAlreadyExistsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.name === "BucketAlreadyOwnedByYou" ||
    err.name === "BucketAlreadyExists" ||
    err.Code === "BucketAlreadyOwnedByYou" ||
    err.Code === "BucketAlreadyExists" ||
    err.$metadata?.httpStatusCode === 409
  );
}

/**
 * Ensures required S3 buckets (`kinetix-avatars`, `kinetix-evidence`) exist idempotently.
 */
export async function ensureBuckets(): Promise<string[]> {
  const s3 = getS3Client();
  const buckets = getRequiredBuckets();

  for (const bucket of buckets) {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (error) {
      if (!isBucketMissingError(error)) {
        throw error;
      }
      try {
        await s3.send(new CreateBucketCommand({ Bucket: bucket }));
      } catch (createError) {
        if (!isBucketAlreadyExistsError(createError)) {
          throw createError;
        }
      }
    }
  }

  return buckets;
}

export async function checkStorageHealth(): Promise<StorageHealthResult> {
  const start = performance.now();
  try {
    const buckets = await ensureBuckets();
    return {
      ok: true,
      latencyMs: Math.round(performance.now() - start),
      buckets,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      buckets: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
