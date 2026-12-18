import type { Prisma } from "@prisma/client";
import type { Tx } from "./db";

type Entry = { actorId?: string | null; action: string; targetType: string; targetId: string; outcome?: string; reason?: string; detail?: Prisma.InputJsonValue };

/** Appends one audit record inside the caller's transaction. Never pass passwords, tokens or raw evidence. */
export const audit = (tx: Tx, entry: Entry) => tx.auditEvent.create({ data: entry });
