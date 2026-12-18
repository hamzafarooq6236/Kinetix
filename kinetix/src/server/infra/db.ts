import "server-only";
import { PrismaClient, type Prisma } from "@prisma/client";

const store = globalThis as unknown as { prisma?: PrismaClient };
export const db = (store.prisma ??= new PrismaClient());
export type Tx = Prisma.TransactionClient;

/** Serializes work on one record for the rest of the transaction. */
export const lock = (tx: Tx, key: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
