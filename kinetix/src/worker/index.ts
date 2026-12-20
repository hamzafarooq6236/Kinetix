import { Queue, Worker } from "bullmq";
import { disconnectDb } from "../server/infra/db";
import { getEnv } from "../server/infra/env";
import {
  closeQueueConnection,
  createWorkerConnection,
  getQueueConnection,
  getRedisPrefix,
} from "../server/infra/redis";
import { ensureBuckets } from "../server/infra/storage";
import {
  MAINTENANCE_QUEUE_NAME,
  processHousekeepingJob,
  registerHousekeepingSchedulers,
} from "./housekeeping";

async function main() {
  getEnv();

  const prefix = getRedisPrefix();
  const workerConnection = createWorkerConnection();
  const pong = await workerConnection.ping();
  if (pong !== "PONG") {
    throw new Error(`Unexpected Redis PING response: ${pong}`);
  }

  const buckets = await ensureBuckets();

  const maintenanceQueue = new Queue(MAINTENANCE_QUEUE_NAME, {
    connection: getQueueConnection(),
    prefix,
  });

  await registerHousekeepingSchedulers(maintenanceQueue);

  const maintenanceWorker = new Worker(
    MAINTENANCE_QUEUE_NAME,
    async (job) => {
      const result = await processHousekeepingJob(job.name);
      console.log(
        `[kinetix-worker] processed maintenance job ${job.name} (${job.id}):`,
        JSON.stringify(result),
      );
      return result;
    },
    {
      connection: workerConnection,
      prefix,
      concurrency: 1,
    },
  );

  maintenanceWorker.on("error", (err) => {
    console.error("[kinetix-worker] worker error:", err);
  });

  await maintenanceWorker.waitUntilReady();

  console.log(
    `[kinetix-worker] ready (prefix=${prefix}, buckets=${buckets.join(",")}, schedulers=credential-expiry,tmp-upload-cleanup)`,
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[kinetix-worker] received ${signal}, draining gracefully...`);
    try {
      await maintenanceWorker.close();
      await maintenanceQueue.close();
      await workerConnection.quit();
      await closeQueueConnection();
      await disconnectDb();
      console.log("[kinetix-worker] shutdown complete.");
      process.exit(0);
    } catch (error) {
      console.error("[kinetix-worker] shutdown error:", error);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("[kinetix-worker] boot failed:", error);
  process.exit(1);
});
