import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BriefEditor } from "@/components/brief-editor";
import { Notice, PageHead } from "@/components/kit";
import { buttonVariants } from "@/components/ui/button";
import { when } from "@/lib/format";
import { requireMember } from "@/lib/session";
import { db } from "@/server/infra/db";
import { readBrief } from "@/server/scoping-service";

export const metadata: Metadata = { title: "Project brief" };

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember(), { id } = await params;
  const project = (await db.project.findFirst({ where: { id, ownerId: a.id }, include: { _count: { select: { versions: true } } } })) ?? notFound();
  return <>
    <PageHead title="Shape your project brief" sub={`${project.title}. Saved privately ${when(project.updatedAt, a.timezone)}.`}>
      {project._count.versions > 0 && <Link href={`/projects/${id}/prd`} className={buttonVariants({ variant: "outline" })}>Review PRD</Link>}
    </PageHead>
    {project.status === "Published" && <Notice title="This project is published">Changes here stay private until you generate a new version, approve it and it passes screening.</Notice>}
    <BriefEditor key={id} projectId={id} initial={readBrief(project.brief)} />
  </>;
}
