// No `server-only`: imported by both `ai-budget-alert-service.ts` and the BullMQ AI/embedding workers.
import { db } from "@/server/infra/db";
import { sendAiBudgetAlertEmail } from "@/server/infra/email";
import { type EmailTransport, getEmailTransport } from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import { logError } from "@/server/infra/logger";
import { type TokenBudgetStatus, evaluateTokenBudget, utcMonthKey } from "@/server/rules/ai";
import {
  AI_BUDGET_ALERT_PERCENT,
  buildAiBudgetAlertKey,
  isAiBudgetAlertDue,
} from "@/server/rules/ai-admin";

/**
 * 80% monthly AI token budget alert (Module 10 / Ticket #11 / FR-109).
 * Sent once per UTC month: an advisory-locked transaction records the `AI_BUDGET_ALERT_SENT`
 * audit event (the idempotency marker) together with one in-app notification per active Admin;
 * branded emails follow after commit with a per-recipient idempotency key.
 */

export const AI_BUDGET_ALERT_ACTION = "AI_BUDGET_ALERT_SENT";
export const AI_BUDGET_ALERT_TARGET = "AiTokenBudget";

export interface AiBudgetAlertDeps {
  now?: () => Date;
  emailTransport?: EmailTransport;
  appUrl?: string;
}

export interface AiBudgetAlertResult {
  sent: boolean;
  alertKey: string | null;
  recipients: number;
  auditEventId: string | null;
}

const NOT_SENT = (alertKey: string | null): AiBudgetAlertResult => ({
  sent: false,
  alertKey,
  recipients: 0,
  auditEventId: null,
});

export async function alertAdminsOfAiBudget(
  status: TokenBudgetStatus,
  deps: AiBudgetAlertDeps = {},
): Promise<AiBudgetAlertResult> {
  if (!isAiBudgetAlertDue(status)) return NOT_SENT(null);

  const now = (deps.now ?? (() => new Date()))();
  const periodMonth = utcMonthKey(now);
  const alertKey = buildAiBudgetAlertKey(periodMonth);
  const alreadySent = async (client: Pick<typeof db, "auditEvent">) =>
    (await client.auditEvent.count({
      where: { action: AI_BUDGET_ALERT_ACTION, targetType: AI_BUDGET_ALERT_TARGET, targetId: alertKey },
    })) > 0;

  if (await alreadySent(db)) return NOT_SENT(alertKey);

  const appUrl = (deps.appUrl ?? getEnv().APP_URL).replace(/\/+$/, "");
  const registryUrl = `${appUrl}/admin/ai`;
  const percentUsed = Math.min(100, Math.floor(status.ratio * 100));
  const title = `AI budget ${percentUsed}% used for ${periodMonth}`.slice(0, 160);
  const body = `Kinetix has used ${status.used.toLocaleString("en-US")} of ${status.budget.toLocaleString(
    "en-US",
  )} AI tokens this month. New AI jobs are refused once the budget runs out.`.slice(0, 1000);

  const outcome = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ai-budget-alert:${alertKey}`}))`;
    if (await alreadySent(tx)) return null;

    const admins = await tx.account.findMany({
      where: { isAdmin: true, status: "Active", emailVerified: true, activeRole: null },
      select: { id: true, email: true, displayName: true },
      orderBy: { createdAt: "asc" },
    });
    // No recipients yet: leave the marker unset so the first provisioned Admin still hears about it.
    if (admins.length === 0) return null;

    for (const admin of admins) {
      await tx.notification.create({
        data: { accountId: admin.id, title, body, link: "/admin/ai" },
      });
    }
    const audit = await tx.auditEvent.create({
      data: {
        actorId: null,
        action: AI_BUDGET_ALERT_ACTION,
        targetType: AI_BUDGET_ALERT_TARGET,
        targetId: alertKey,
        outcome: "Success",
        reason: `Monthly AI token usage reached ${AI_BUDGET_ALERT_PERCENT}% of the budget`,
        detail: {
          periodMonth,
          used: status.used,
          budget: status.budget,
          ratio: status.ratio,
          recipients: admins.map((a) => a.id),
        },
      },
    });
    return { admins, auditEventId: audit.id };
  });

  if (!outcome) return NOT_SENT(alertKey);

  const transport = deps.emailTransport ?? getEmailTransport();
  for (const admin of outcome.admins) {
    try {
      await sendAiBudgetAlertEmail(
        {
          to: admin.email,
          accountId: admin.id,
          displayName: admin.displayName,
          periodMonth,
          percentUsed,
          usedTokens: status.used,
          budgetTokens: status.budget,
          registryUrl,
          alertKey,
        },
        transport,
      );
    } catch (error) {
      logError("ai.budget_alert.email_failed", {
        accountId: admin.id,
        alertKey,
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  return {
    sent: true,
    alertKey,
    recipients: outcome.admins.length,
    auditEventId: outcome.auditEventId,
  };
}

/** Reads this UTC month's token usage and fires the idempotent 80% budget alert if due. */
export async function checkAndAlertAiBudget(
  deps: AiBudgetAlertDeps = {},
): Promise<AiBudgetAlertResult> {
  const now = (deps.now ?? (() => new Date()))();
  const aggregate = await db.aiTokenUsage.aggregate({
    where: { periodMonth: utcMonthKey(now) },
    _sum: { totalTokens: true },
  });
  const status = evaluateTokenBudget(aggregate._sum.totalTokens ?? 0, getEnv().AI_MONTHLY_TOKEN_BUDGET);
  return alertAdminsOfAiBudget(status, { ...deps, now: () => now });
}
