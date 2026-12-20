import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/kit";
import { AiPermissions } from "@/components/settings";
import { SampleBadge } from "@/components/system";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const a = await requireAccount();
  return <>
    <PageHead title="Settings" sub={a.email} />
    <div className="grid gap-12 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className="grid content-start gap-1 text-sm"><a href="#ai" className="rounded-md bg-muted px-3 py-2 font-medium">AI permissions</a><a href="#notify" className="rounded-md px-3 py-2 text-muted-foreground hover:bg-muted">Notifications</a><Link href="/profile" className="rounded-md px-3 py-2 text-muted-foreground hover:bg-muted">Profile, email and roles</Link></nav>
      <div className="grid gap-12">
        <section id="ai" aria-labelledby="ai-h"><div className="mb-4 flex flex-wrap items-center gap-3"><h2 id="ai-h" className="text-xl font-semibold">AI permissions</h2><SampleBadge /></div><p className="mb-5 max-w-[64ch] text-muted-foreground">What agents may read and do on your projects without asking first. These apply to every agent; a freelancer cannot widen them.</p><AiPermissions /></section>
        <section id="notify" aria-labelledby="n-h"><h2 id="n-h" className="text-xl font-semibold">Notifications</h2><p className="mt-2 max-w-[64ch] text-muted-foreground">Kinetix tells you about identity reviews, project decisions, invitations and anything waiting for your approval. <Link href="/notifications" className="text-foreground underline">See your notifications</Link></p></section>
      </div>
    </div>
  </>;
}
