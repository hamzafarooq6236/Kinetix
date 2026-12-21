// No `server-only`: imported by the BullMQ worker for budget alerts.
import { render } from "@react-email/render";
import { AiBudgetAlertTemplate } from "./templates/ai-budget-alert";
import { ConfirmEmailTemplate } from "./templates/confirm-email";
import { ConfirmEmailChangeTemplate } from "./templates/confirm-email-change";
import { EmailChangeAlertTemplate } from "./templates/email-change-alert";
import { PasswordResetNoticeTemplate } from "./templates/password-reset-notice";
import { ProjectInvitationTemplate } from "./templates/project-invitation";
import { ResetPasswordTemplate } from "./templates/reset-password";
import {
  type ScreeningDecisionEmailOutcome,
  ScreeningDecisionTemplate,
} from "./templates/screening-decision";
import {
  type VerificationDecisionOutcome,
  VerificationDecisionTemplate,
} from "./templates/verification-decision";
import {
  type EmailSendResult,
  type EmailTransport,
  getEmailTransport,
} from "./transport";

export interface SendConfirmEmailInput {
  to: string;
  displayName: string;
  confirmUrl: string;
  tokenId: string;
}

export async function sendConfirmEmail(
  input: SendConfirmEmailInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = ConfirmEmailTemplate({
    displayName: input.displayName,
    confirmUrl: input.confirmUrl,
    expiresHours: 24,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject: "Confirm your Kinetix email address",
    html,
    text,
    idempotencyKey: `confirm-email-${input.tokenId}`,
    headers: {
      "X-Kinetix-Purpose": "ConfirmEmail",
    },
  });
}

export interface SendResetPasswordEmailInput {
  to: string;
  displayName: string;
  resetUrl: string;
  tokenId: string;
}

export async function sendResetPasswordEmail(
  input: SendResetPasswordEmailInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = ResetPasswordTemplate({
    displayName: input.displayName,
    resetUrl: input.resetUrl,
    expiresMinutes: 30,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject: "Reset your Kinetix passphrase",
    html,
    text,
    idempotencyKey: `reset-password-${input.tokenId}`,
    headers: {
      "X-Kinetix-Purpose": "ResetPassword",
    },
  });
}

export interface SendPasswordResetNoticeInput {
  to: string;
  displayName: string;
  signInUrl: string;
  tokenId: string;
}

export async function sendPasswordResetNotice(
  input: SendPasswordResetNoticeInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = PasswordResetNoticeTemplate({
    displayName: input.displayName,
    signInUrl: input.signInUrl,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject: "Your Kinetix passphrase was reset",
    html,
    text,
    idempotencyKey: `reset-password-notice-${input.tokenId}`,
    headers: {
      "X-Kinetix-Purpose": "ResetPasswordNotice",
    },
  });
}

export interface SendConfirmEmailChangeInput {
  to: string;
  displayName: string;
  confirmUrl: string;
  tokenId: string;
}

export async function sendConfirmEmailChangeEmail(
  input: SendConfirmEmailChangeInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = ConfirmEmailChangeTemplate({
    displayName: input.displayName,
    newEmail: input.to,
    confirmUrl: input.confirmUrl,
    expiresHours: 24,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject: "Confirm your new Kinetix email address",
    html,
    text,
    idempotencyKey: `change-email-confirm-${input.tokenId}`,
    headers: {
      "X-Kinetix-Purpose": "ChangeEmailConfirm",
    },
  });
}

export interface SendEmailChangeAlertInput {
  to: string;
  displayName: string;
  requestedNewEmail: string;
  recoverUrl: string;
  tokenId: string;
}

export async function sendEmailChangeAlert(
  input: SendEmailChangeAlertInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = EmailChangeAlertTemplate({
    displayName: input.displayName,
    previousEmail: input.to,
    requestedNewEmail: input.requestedNewEmail,
    recoverUrl: input.recoverUrl,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject: "Security alert: email address change requested on Kinetix",
    html,
    text,
    idempotencyKey: `change-email-alert-${input.tokenId}`,
    headers: {
      "X-Kinetix-Purpose": "ChangeEmailAlert",
    },
  });
}

export interface SendVerificationDecisionEmailInput {
  to: string;
  displayName: string;
  subjectKind: "identity" | "evidence";
  itemId: string;
  itemLabel: string;
  decision: VerificationDecisionOutcome;
  reason: string;
  bonusCreditsGranted?: number;
  actionUrl: string;
}

export async function sendVerificationDecisionEmail(
  input: SendVerificationDecisionEmailInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = VerificationDecisionTemplate({
    displayName: input.displayName,
    subjectKind: input.subjectKind,
    itemLabel: input.itemLabel,
    decision: input.decision,
    reason: input.reason,
    bonusCreditsGranted: input.bonusCreditsGranted,
    actionUrl: input.actionUrl,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  const subjectPrefix =
    input.subjectKind === "identity"
      ? "Kinetix identity verification"
      : "Kinetix competence evidence";

  return transport.send({
    to: input.to,
    subject: `${subjectPrefix}: ${input.decision}`,
    html,
    text,
    idempotencyKey: `verification-${input.subjectKind}-${input.itemId}-${input.decision.toLowerCase()}`,
    headers: {
      "X-Kinetix-Purpose": "VerificationDecision",
    },
  });
}

export interface SendAiBudgetAlertEmailInput {
  to: string;
  accountId: string;
  displayName: string;
  periodMonth: string;
  percentUsed: number;
  usedTokens: number;
  budgetTokens: number;
  registryUrl: string;
  alertKey: string;
}

export async function sendAiBudgetAlertEmail(
  input: SendAiBudgetAlertEmailInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = AiBudgetAlertTemplate({
    displayName: input.displayName,
    periodMonth: input.periodMonth,
    percentUsed: input.percentUsed,
    usedTokens: input.usedTokens,
    budgetTokens: input.budgetTokens,
    registryUrl: input.registryUrl,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject: `Kinetix AI budget: ${input.percentUsed}% used for ${input.periodMonth}`,
    html,
    text,
    idempotencyKey: `ai-budget-alert-${input.alertKey}-${input.accountId}`,
    headers: {
      "X-Kinetix-Purpose": "AiBudgetAlert",
    },
  });
}

export interface SendScreeningDecisionEmailInput {
  to: string;
  displayName: string;
  screeningId: string;
  projectTitle: string;
  prdVersionNumber: number;
  decision: ScreeningDecisionEmailOutcome;
  reason: string;
  actionUrl: string;
}

export async function sendScreeningDecisionEmail(
  input: SendScreeningDecisionEmailInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = ScreeningDecisionTemplate({
    displayName: input.displayName,
    projectTitle: input.projectTitle,
    prdVersionNumber: input.prdVersionNumber,
    decision: input.decision,
    reason: input.reason,
    actionUrl: input.actionUrl,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  const subject =
    input.decision === "Clear"
      ? `Kinetix PRD v${input.prdVersionNumber} cleared and published`
      : `Kinetix PRD v${input.prdVersionNumber} kept held after review`;

  return transport.send({
    to: input.to,
    subject,
    html,
    text,
    idempotencyKey: `screening-decision-${input.screeningId}-${input.decision.toLowerCase()}`,
    headers: {
      "X-Kinetix-Purpose": "ScreeningDecision",
    },
  });
}

export interface SendProjectInvitationEmailInput {
  to: string;
  displayName: string;
  invitationId: string;
  projectTitle: string;
  kind: "Priority" | "Manual";
  creditExempt: boolean;
  rank: number | null;
  actionUrl: string;
}

/** Ticket #18: priority (top-5, credit-exempt) and Client-initiated project invitations. */
export async function sendProjectInvitationEmail(
  input: SendProjectInvitationEmailInput,
  transport: EmailTransport = getEmailTransport(),
): Promise<EmailSendResult> {
  const element = ProjectInvitationTemplate({
    displayName: input.displayName,
    projectTitle: input.projectTitle,
    kind: input.kind,
    creditExempt: input.creditExempt,
    rank: input.rank,
    actionUrl: input.actionUrl,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return transport.send({
    to: input.to,
    subject:
      input.kind === "Priority"
        ? `Priority invitation: ${input.projectTitle}`
        : `You were invited to ${input.projectTitle} on Kinetix`,
    html,
    text,
    idempotencyKey: `project-invitation-${input.invitationId}`,
    headers: {
      "X-Kinetix-Purpose": "ProjectInvitation",
    },
  });
}
