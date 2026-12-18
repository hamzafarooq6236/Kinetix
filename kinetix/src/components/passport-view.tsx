import type { ReactNode } from "react";
import { Columns, Panel, Row, Stack, Status, Tag } from "@/components/kit";
import { day, initials } from "@/lib/format";
import type { passport } from "@/server/verification-service";

export function PassportView({ p, children }: { p: Awaited<ReturnType<typeof passport>>; children?: ReactNode }) {
  const credentialPoints = 5 * Math.min(4, p.certificates);
  return (
    <Columns>
      <Stack>
        <Panel title="Professional profile">
          <div className="mb-4 flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#cfe2d9] text-xl font-bold text-[#214f42]" aria-hidden="true">{initials(p.displayName)}</span>
            <div className="min-w-0">
              <h3 className="text-xl font-bold break-words">{p.displayName}</h3>
              <p className="text-sm break-words text-muted-foreground">{p.headline}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Tag tone={p.identityStatus === "Approved" ? "ok" : "warn"}>Mock identity {p.identityStatus === "None" ? "not requested" : p.identityStatus.toLowerCase()}</Tag>
                <Tag tone="info">{p.badge}</Tag>
                <Status value={p.availability} />
              </div>
            </div>
          </div>
          <Row label="Skills">{p.skills.join(", ")}</Row>
          {p.portfolioUrl && <Row label="Portfolio"><a href={p.portfolioUrl} rel="noreferrer nofollow" target="_blank" className="break-all text-primary underline">{p.portfolioUrl}</a></Row>}
          <Row label="Completed projects">{p.completed}</Row>
          <Row label="Competency points">{p.points}</Row>
          <Row label="Reputation">{p.reputation} / 100{!p.completed && ", no work history yet"}</Row>
          <p className="mt-3 text-xs text-muted-foreground">These are platform indicators, not validated professional qualifications.</p>
        </Panel>
        {children}
      </Stack>
      <Stack>
        <Panel title="How points are counted">
          <Row label="Completed projects">{10 * p.completed} points</Row>
          <Row label="Original QA scores">{p.points - 10 * p.completed - credentialPoints} points</Row>
          <Row label="Approved credentials">{credentialPoints} points</Row>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">A badge above New also needs completed projects. Credentials alone cannot earn it.</p>
        </Panel>
        <Panel title="Approved credentials">
          {p.credentials.map((c) => (
            <div key={c.id} className="border-b py-3 text-sm last:border-0">
              <strong className="break-words">{c.title}</strong>
              <p className="break-words text-muted-foreground">{c.issuer}. Issued {day(c.issueDate)}{c.expiryDate && `, expires ${day(c.expiryDate)}`}. Score: {c.issuerScore ?? "Not assessed"}.</p>
            </div>
          ))}
          {!p.credentials.length && <p className="text-sm text-muted-foreground">No approved credential. This does not prevent matching.</p>}
        </Panel>
      </Stack>
    </Columns>
  );
}
