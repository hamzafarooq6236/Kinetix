import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/infra/db";
import {
  type CreditGrantKind,
  computeCappedCreditGrant,
} from "@/server/rules/credits";

export type CreditServiceErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "INVALID_CREDIT_INPUT";

export class CreditServiceError extends Error {
  readonly code: CreditServiceErrorCode;
  readonly status: number;

  constructor(code: CreditServiceErrorCode, status: number, message: string) {
    super(message);
    this.name = "CreditServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface GrantCreditsInput {
  accountId: string;
  kind: CreditGrantKind;
  amount: number;
  eventKey: string;
}

export interface GrantCreditsResult {
  granted: boolean;
  amountGranted: number;
  balance: number;
  capped: boolean;
  eventId: string | null;
}

export interface CreditEventSummary {
  id: string;
  kind: string;
  amount: number;
  eventKey: string;
  createdAt: Date;
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

/**
 * Computes the current integer Earn-to-Bid credit balance by summing CreditEvent ledger entries.
 */
export async function getCreditBalance(
  accountId: string,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  const client = tx ?? db;
  const aggregate = await client.creditEvent.aggregate({
    where: { accountId },
    _sum: { amount: true },
  });
  return aggregate._sum.amount ?? 0;
}

async function grantCreditsWithinTx(
  client: Prisma.TransactionClient,
  input: GrantCreditsInput,
): Promise<GrantCreditsResult> {
  const accountId = input.accountId.trim();
  const kind = input.kind.trim();
  const eventKey = input.eventKey.trim();

  if (!accountId || !kind || !eventKey || !Number.isFinite(input.amount)) {
    throw new CreditServiceError(
      "INVALID_CREDIT_INPUT",
      400,
      "Account ID, credit kind, finite amount, and eventKey are required.",
    );
  }

  // Serialize per-account credit writes inside the active transaction so cap enforcement and idempotency never race.
  await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`credit:${accountId}`}))`;

  const existing = await client.creditEvent.findUnique({
    where: { eventKey },
    select: { id: true },
  });

  if (existing) {
    const balance = await getCreditBalance(accountId, client);
    return {
      granted: false,
      amountGranted: 0,
      balance,
      capped: false,
      eventId: existing.id,
    };
  }

  const currentBalance = await getCreditBalance(accountId, client);
  const { grantedAmount, nextBalance, capped } = computeCappedCreditGrant(
    currentBalance,
    input.amount,
  );

  if (grantedAmount <= 0) {
    return {
      granted: false,
      amountGranted: 0,
      balance: currentBalance,
      capped,
      eventId: null,
    };
  }

  const inserted = await client.creditEvent.createMany({
    data: [
      {
        accountId,
        kind,
        amount: grantedAmount,
        eventKey,
      },
    ],
    skipDuplicates: true,
  });

  const saved = await client.creditEvent.findUnique({
    where: { eventKey },
    select: { id: true },
  });

  if (inserted.count === 0) {
    const balance = await getCreditBalance(accountId, client);
    return {
      granted: false,
      amountGranted: 0,
      balance,
      capped: false,
      eventId: saved?.id ?? null,
    };
  }

  return {
    granted: true,
    amountGranted: grantedAmount,
    balance: nextBalance,
    capped,
    eventId: saved?.id ?? null,
  };
}

/**
 * Grants credits idempotently via unique `eventKey` inside a transaction while enforcing the hard balance cap (20).
 */
export async function grantCreditsIdempotent(
  input: GrantCreditsInput,
  tx?: Prisma.TransactionClient,
): Promise<GrantCreditsResult> {
  if (tx) {
    return grantCreditsWithinTx(tx, input);
  }

  try {
    return await db.$transaction((innerTx) =>
      grantCreditsWithinTx(innerTx, input),
    );
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      const existing = await db.creditEvent.findUnique({
        where: { eventKey: input.eventKey.trim() },
        select: { id: true },
      });
      const balance = await getCreditBalance(input.accountId.trim());
      return {
        granted: false,
        amountGranted: 0,
        balance,
        capped: false,
        eventId: existing?.id ?? null,
      };
    }
    throw error;
  }
}

export async function listCreditEvents(
  accountId: string,
  limit = 20,
): Promise<CreditEventSummary[]> {
  return db.creditEvent.findMany({
    where: { accountId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      kind: true,
      amount: true,
      eventKey: true,
      createdAt: true,
    },
  });
}
