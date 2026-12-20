import type { Metadata } from "next";
import Link from "next/link";
import { createProject } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { PageHead } from "@/components/kit";
import { ScopingAssistant } from "@/components/scoping";
import { SampleBadge } from "@/components/system";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: "Post a project" };

export default async function NewProject({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  await requireMember();
  const { state } = await searchParams;
  return <>
    <PageHead title="Post a project" sub="Describe the result. The Scoping Assistant turns it into a plan you can edit before anything is funded." badge={<SampleBadge />} />
    <ScopingAssistant failed={state === "failed"} />
    <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm text-muted-foreground">
      <p>Prefer the full brief form? It builds a PRD with the posting checks and real talent matching. <Link href="/dashboard" className="text-foreground underline">See your projects</Link></p>
      <ActionForm action={createProject} submit="Start a detailed brief" variant="outline" size="sm" />
    </div>
  </>;
}
