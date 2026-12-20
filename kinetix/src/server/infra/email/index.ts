import "server-only";
import { render } from "@react-email/render";
import { ConfirmEmailTemplate } from "./templates/confirm-email";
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
