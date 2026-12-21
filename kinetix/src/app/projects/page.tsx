import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, FileText, Lock } from "lucide-react";
import { NewProjectForm } from "@/components/scopescribe/new-project-form";
import { GateSpineShell } from "@/components/workspace/gate-spine-shell";
import { getCurrentSession } from "@/server/auth-service";
import { verifyCanCreateOrPublishPrd } from "@/server/onboarding-service";
import { listOwnedProjects } from "@/server/scoping-service";

export const dynamic = "force-dynamic";

const UPDATED = new Intl.DateTimeFormat("en-PK", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function ProjectsPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin?next=/projects");
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const accountId = activeSession.account.id;
  const [projects, gate] = await Promise.all([
    listOwnedProjects(accountId),
    verifyCanCreateOrPublishPrd(accountId),
  ]);

  const balanced = projects.filter((project) => project.milestonePlanOk).length;

  return (
    <GateSpineShell
      activeNav="projects"
      spineEyebrow={`Client · ${activeSession.account.displayName}`}
      spineTitle={`Projects ${projects.length}`}
      spineChip={
        gate.allowed
          ? { label: "Drafting open", tone: "ok" }
          : { label: "Drafting locked", tone: "warn" }
      }
      steps={projects.map((project) => ({
        id: project.id,
        label: project.title || "Untitled project",
        detail: project.latestVersionNumber
          ? `v${project.latestVersionNumber} · ${project.latestVersionStatus}`
          : "Draft only",
        done: project.milestonePlanOk,
      }))}
      currentStepIndex={0}
      progressPercent={projects.length ? (balanced / projects.length) * 100 : 0}
      spineFooter={
        <p className="border-t border-[var(--color-hairline)] pt-4 text-xs leading-relaxed text-[var(--color-muted)]">
          Filled nodes are projects whose milestones add up to the budget to the paisa,
          with every date on or before the deadline.
        </p>
      }
    >
      <div className="space-y-5">
        <header>
          <p className="text-xs text-[var(--color-muted)]">ScopeScribe</p>
          <h1 className="mt-1 text-2xl font-medium text-[var(--color-rail)] sm:text-[28px]">
            Your projects
          </h1>
        </header>

        <section
          aria-labelledby="new-project-heading"
          className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5"
        >
          <h2 id="new-project-heading" className="text-[15px] font-medium text-[var(--color-rail)]">
            Draft a new PRD
          </h2>
          {gate.allowed ? (
            <div className="mt-3">
              <NewProjectForm />
            </div>
          ) : (
            <div className="mt-3 flex items-start gap-2.5 rounded-lg bg-[var(--color-warn-surface)] p-3.5 text-sm text-[var(--color-ink)]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warn)]" aria-hidden="true" />
              <div className="space-y-2">
                <p>{gate.message}</p>
                <Link
                  href="/onboarding?role=Client"
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-accent)] hover:underline"
                >
                  Continue Client setup
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="project-list-heading">
          <h2 id="project-list-heading" className="sr-only">
            Projects
          </h2>
          {projects.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D7D9E3] bg-[var(--color-surface)] p-5 text-sm text-[var(--color-muted)]">
              No projects yet. Start a PRD above; you can save the draft at any point and
              freeze it as v1 when it is ready.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-hairline)] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]">
              {projects.map((project) => (
                <li key={project.id}>
                  <Link
                    href={`/projects/${project.id}/prd`}
                    className="flex items-center gap-3 px-4 py-3.5 hover:bg-[var(--color-canvas)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[var(--color-rail)]">
                        {project.title || "Untitled project"}
                      </span>
                      <span className="block text-xs text-[var(--color-muted)]">
                        {project.latestVersionNumber
                          ? `v${project.latestVersionNumber} ${project.latestVersionStatus}`
                          : "Draft only"}{" "}
                        · {project.milestonePlanOk ? "milestones balance" : "milestones open"} ·
                        updated {UPDATED.format(new Date(project.updatedAt))}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </GateSpineShell>
  );
}
