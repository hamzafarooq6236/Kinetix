import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/kit";
import { Mono, SampleBadge } from "@/components/system";
import { Chat } from "@/components/workspace";
import { INBOX } from "@/lib/demo";
import { requireAccount } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  await requireAccount();
  const { t } = await searchParams, open = INBOX.find((x) => x.id === t);
  return <>
    <PageHead title="Messages" sub="Project threads with people and agents. Agents post updates here; they never message you outside a project." badge={<SampleBadge />} />
    <div className="grid overflow-hidden rounded-xl border bg-card md:grid-cols-[300px_minmax(0,1fr)]">
      <nav aria-label="Threads" className={cn("border-b md:block md:border-r md:border-b-0", open && "hidden")}>
        <ul className="divide-y">{INBOX.map((x) => <li key={x.id}><Link href={`/messages?t=${x.id}`} aria-current={open?.id === x.id ? "page" : undefined} className={cn("grid gap-1 px-4 py-3 hover:bg-muted", open?.id === x.id && "bg-muted")}>
          <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{x.title}</span><span className="shrink-0 text-xs text-muted-foreground">{x.at}</span></span>
          <span className="flex items-center gap-2"><span className="line-clamp-1 text-sm text-muted-foreground">{x.last}</span>{x.unread > 0 && <Mono className="rounded bg-lime px-1.5 text-[11px] text-lime-ink">{x.unread}<span className="sr-only"> unread</span></Mono>}</span>
        </Link></li>)}</ul>
      </nav>
      <section aria-label={open ? open.title : "No thread open"} className={cn("min-w-0 p-4 sm:p-6", !open && "hidden md:block")}>
        {open ? <><div className="mb-5 flex items-center justify-between gap-3 border-b pb-4"><h2 className="font-semibold">{open.title}</h2><Link href="/messages" className="text-sm underline md:hidden">All threads</Link></div>{open.id === "campus-portal" ? <Chat /> : <p className="text-sm text-muted-foreground">This sample thread has no messages to show yet.</p>}</>
          : <div className="grid h-full place-items-center py-16 text-center"><p className="text-sm text-muted-foreground">Choose a thread to read it.</p></div>}
      </section>
    </div>
  </>;
}
