import type { Metadata } from "next";
import Link from "next/link";
import { readNotifications } from "@/app/actions";
import { Empty, PageHead, Panel, Tag } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { when } from "@/lib/format";
import { requireAccount } from "@/lib/session";
import { db } from "@/server/infra/db";

export const metadata: Metadata = { title: "Notifications" };

export default async function Notifications() {
  const a = await requireAccount();
  const items = await db.notification.findMany({ where: { accountId: a.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <>
      <PageHead title="Notifications" sub="Decisions and events that affect your account.">
        {items.some((n) => !n.readAt) && <form action={readNotifications}><Button type="submit" variant="outline">Mark all as read</Button></form>}
      </PageHead>
      <Panel title="Latest" flush>
        {items.length ? (
          <ul className="divide-y">
            {items.map((n) => (
              <li key={n.id} className="flex gap-3 px-5 py-4 text-sm">
                <div className="min-w-0 flex-1">
                  <strong>{n.title}</strong>
                  <p className="mt-1 break-words text-muted-foreground">{n.body}</p>
                  <small className="text-xs text-muted-foreground">{when(n.createdAt, a.timezone)}</small>
                  {n.link && <Link href={n.link} aria-label={`Open: ${n.title}`} className="flex min-h-11 w-fit items-center text-primary underline">Open</Link>}
                </div>
                {!n.readAt && <Tag tone="info">Unread</Tag>}
              </li>
            ))}
          </ul>
        ) : <Empty title="Nothing new">You will see identity, project and invitation updates here.</Empty>}
      </Panel>
    </>
  );
}
