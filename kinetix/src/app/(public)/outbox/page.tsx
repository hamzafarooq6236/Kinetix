import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { heading } from "@/components/auth-tabs";
import { when } from "@/lib/format";
import { db } from "@/server/infra/db";

export const metadata: Metadata = { title: "Local outbox", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Demonstration aid. It exposes account links, so it exists only when MAIL_OUTBOX=1. */
export default async function Outbox() {
  if (process.env.MAIL_OUTBOX !== "1") notFound();
  const messages = await db.emailMessage.findMany({ orderBy: { createdAt: "desc" }, take: 15 });
  return (
    <>
      <h1 className={heading}>Local outbox</h1>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">Emails queued by this demonstration. None were sent.</p>
      <ul className="divide-y rounded-[10px] border">
        {messages.map((m) => (
          <li key={m.id} className="p-4 text-[13px]">
            <strong className="block text-sm">{m.subject}</strong>
            <span className="block break-all text-muted-foreground">To {m.recipient}</span>
            <span className="block text-muted-foreground">{when(m.createdAt, "Asia/Karachi")}</span>
            {m.link && <Link href={m.link} prefetch={false} className="mt-1 inline-flex min-h-11 items-center text-primary underline">Open link</Link>}
          </li>
        ))}
        {!messages.length && <li className="p-6 text-sm text-muted-foreground">No emails yet.</li>}
      </ul>
    </>
  );
}
