import "server-only";
import {
  type HealthReport,
  aggregateHealthReport,
} from "@/server/rules/infra";
import { checkDbHealth } from "./db";
import { checkRedisHealth } from "./redis";
import { checkStorageHealth } from "./storage";

export async function getHealthReport(): Promise<HealthReport> {
  const [db, redis, storage] = await Promise.all([
    checkDbHealth(),
    checkRedisHealth(),
    checkStorageHealth(),
  ]);

  return aggregateHealthReport(
    { db, redis, storage },
    new Date().toISOString(),
  );
}
