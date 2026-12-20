import "server-only";
import { render } from "@react-email/render";
import { ConfirmEmailTemplate } from "./templates/confirm-email";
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
