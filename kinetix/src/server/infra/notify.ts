import type { Tx } from "./db";

export const notify = (tx: Tx, accountId: string, title: string, body: string, link?: string) =>
  tx.notification.create({ data: { accountId, title, body, link } });

// shortcut: messages stay in the outbox table, add an SMTP worker when Module 9 is built.
export const queueEmail = (tx: Tx, recipient: string, subject: string, body: string, link?: string) =>
  tx.emailMessage.create({ data: { recipient, subject, body, link } });
