// No `server-only`: imported by the BullMQ worker for budget alerts.
import nodemailer from "nodemailer";
import { Resend } from "resend";
import { getEnv } from "@/server/infra/env";
import type { EnvConfig } from "@/server/rules/infra";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  headers?: Record<string, string>;
}

export interface EmailSendResult {
  messageId: string;
  deliveredTo: string;
  intendedTo: string;
  transport: "resend" | "smtp" | "capture";
}

export interface EmailTransport {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export interface CapturedEmail extends EmailMessage {
  messageId: string;
  deliveredTo: string;
  intendedTo: string;
  sentAt: Date;
}

export interface MemoryEmailTransport extends EmailTransport {
  readonly sent: CapturedEmail[];
  clear(): void;
}

/**
 * Resolves the target recipient and subject when `RESEND_DEV_REDIRECT_TO` is active
 * in local development (so `onboarding@resend.dev` delivers cleanly to a verified inbox).
 */
export function applyDevRedirect(
  message: EmailMessage,
  devRedirectTo?: string,
): { to: string; subject: string; headers: Record<string, string> } {
  const redirect = devRedirectTo?.trim();
  const baseHeaders = { ...(message.headers ?? {}) };

  if (!redirect || redirect.toLowerCase() === message.to.toLowerCase()) {
    return {
      to: message.to,
      subject: message.subject,
      headers: baseHeaders,
    };
  }

  return {
    to: redirect,
    subject: `[Intended for: ${message.to}] ${message.subject}`,
    headers: {
      ...baseHeaders,
      "X-Kinetix-Intended-To": message.to,
    },
  };
}

export function createResendTransport(
  env: Pick<
    EnvConfig,
    "EMAIL_FROM" | "RESEND_API_KEY" | "RESEND_DEV_REDIRECT_TO"
  >,
): EmailTransport {
  if (!env.RESEND_API_KEY) {
    throw new Error(
      "RESEND_API_KEY must be configured when EMAIL_TRANSPORT=resend.",
    );
  }
  const resend = new Resend(env.RESEND_API_KEY);

  return {
    async send(message: EmailMessage): Promise<EmailSendResult> {
      const target = applyDevRedirect(message, env.RESEND_DEV_REDIRECT_TO);
      const { data, error } = await resend.emails.send(
        {
          from: env.EMAIL_FROM,
          to: target.to,
          subject: target.subject,
          html: message.html,
          text: message.text,
          headers: target.headers,
        },
        message.idempotencyKey
          ? { idempotencyKey: message.idempotencyKey }
          : undefined,
      );

      if (error || !data) {
        throw new Error(
          `Resend delivery failed: ${error?.name ?? "Unknown"}: ${error?.message ?? "no response data"}`,
        );
      }

      return {
        messageId: data.id,
        deliveredTo: target.to,
        intendedTo: message.to,
        transport: "resend",
      };
    },
  };
}

export function createSmtpTransport(
  env: Pick<EnvConfig, "EMAIL_FROM" | "SMTP_HOST" | "SMTP_PORT">,
): EmailTransport {
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: false,
  });

  return {
    async send(message: EmailMessage): Promise<EmailSendResult> {
      const info = await transporter.sendMail({
        from: env.EMAIL_FROM,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: message.headers,
      });

      return {
        messageId: info.messageId,
        deliveredTo: message.to,
        intendedTo: message.to,
        transport: "smtp",
      };
    },
  };
}

export function createMemoryEmailTransport(): MemoryEmailTransport {
  const sent: CapturedEmail[] = [];
  let seq = 0;

  return {
    sent,
    clear() {
      sent.length = 0;
    },
    async send(message: EmailMessage): Promise<EmailSendResult> {
      seq += 1;
      const messageId = `capture-${seq}`;
      sent.push({
        ...message,
        messageId,
        deliveredTo: message.to,
        intendedTo: message.to,
        sentAt: new Date(),
      });
      return {
        messageId,
        deliveredTo: message.to,
        intendedTo: message.to,
        transport: "capture",
      };
    },
  };
}

let testEmailTransportOverride: EmailTransport | null = null;
let cachedRuntimeTransport: EmailTransport | null = null;

export function setEmailTransportForTests(
  transport: EmailTransport | null,
): void {
  testEmailTransportOverride = transport;
}

export function getEmailTransport(): EmailTransport {
  if (testEmailTransportOverride) {
    return testEmailTransportOverride;
  }
  if (!cachedRuntimeTransport) {
    const env = getEnv();
    cachedRuntimeTransport =
      env.EMAIL_TRANSPORT === "smtp"
        ? createSmtpTransport(env)
        : createResendTransport(env);
  }
  return cachedRuntimeTransport;
}
