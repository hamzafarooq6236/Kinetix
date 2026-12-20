import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/kit";
import { EmptyState, SampleBadge, Stepper } from "@/components/system";
import { buttonVariants } from "@/components/ui/button";
import { Workspace } from "@/components/workspace";
import { PROJECT } from "@/lib/demo";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Project workspace" };

export default async function WorkspacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ run?: string }> }) {
  await requireAccount();
  const [{ id }, { run }] = await Promise.all([params, searchParams]);
  if (id !== PROJECT.id) return <EmptyState icon={Lock} title="You do not have access to this project" action={<Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>Back to dashboard</Link>}>Only the client, the assigned freelancers and administrators can open a project workspace. Ask the client to add you.</EmptyState>;
  return <>
    <PageHead title={PROJECT.title} sub={`Client ${PROJECT.client}. Budget Rs 85,000 across 3 milestones.`} badge={<SampleBadge />}>
      <Link href="/projects/new" className={buttonVariants({ variant: "outline" })}>View plan</Link>
    </PageHead>
    <div className="mb-6"><Stepper label="Project progress" steps={[{ label: "Describe", state: "done" }, { label: "Plan", state: "done" }, { label: "Approve", state: "done" }, { label: "Build", state: "current" }, { label: "Accept", state: "todo" }]} /></div>
    <Workspace fail={run === "failed"} />
  </>;
}
