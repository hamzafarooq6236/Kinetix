import type { Metadata } from "next";
import Link from "next/link";
import { configureFunction, setBudget } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Area, Choice, Columns, Empty, Field, Notice, PageHead, Panel, Row, Stack, Status, TabLinks, Tag } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { when, words } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { monthlyUsage, usageReport } from "@/server/ai-service";
import { inspectAudit } from "@/server/audit-service";
import { db } from "@/server/infra/db";

export const metadata: Metadata = { title: "AI and audit" };
const TABS = ["registry", "calls", "audit"] as const;
const count = (n: number) => n.toLocaleString("en-PK");
const percent = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : "No jobs");

async function Registry({ selected, zone }: { selected: string; zone: string }) {
  const [functions, usage] = await Promise.all([usageReport(), monthlyUsage()]);
  const f = functions.find((x) => x.id === selected) ?? functions[0], share = usage.budget ? usage.used / usage.budget : 1;
  const history = await db.aiConfigVersion.findMany({ where: { functionId: f.id }, orderBy: { version: "desc" }, take: 10 });
  return <>
    {!process.env.AI_API_KEY && <Notice title="The offline rules are in use">No AI key is configured. Calls use no tokens, and their results are rule-based rather than model output.</Notice>}
    {share >= 1 ? <Notice tone="bad" title="The monthly token budget is used up">New AI calls are held until the budget is raised or the next month starts.</Notice> : share >= 0.8 && <Notice tone="warn" title={`${Math.floor(share * 100)} percent of the monthly token budget is used`}>New AI calls stop at 100 percent.</Notice>}
    <Columns>
      <Stack>
        <Panel title="Registered functions" aside={<span className="text-xs text-muted-foreground">3 Agents and 9 Capabilities</span>} flush>
          <Table><TableHeader><TableRow><TableHead className="pl-5">Function</TableHead><TableHead>State</TableHead><TableHead>Threshold</TableHead><TableHead>Jobs</TableHead><TableHead>Valid results</TableHead><TableHead>Sent to a human</TableHead><TableHead>Cache hits</TableHead><TableHead className="pr-5">Tokens</TableHead></TableRow></TableHeader>
            <TableBody>{functions.map((x) => <TableRow key={x.id} data-state={x.id === f.id ? "selected" : undefined}><TableCell className="pl-5"><Link href={`/admin/ai?tab=registry&fn=${x.id}`} aria-current={x.id === f.id ? "true" : undefined} className="flex min-h-11 items-center font-semibold text-primary underline">{x.id} {x.name}</Link></TableCell><TableCell><Tag tone={x.implemented ? "ok" : "plain"}>{x.implemented ? "Built" : "Planned"}</Tag></TableCell><TableCell>{x.threshold.toFixed(2)}</TableCell><TableCell>{x.jobs}</TableCell><TableCell>{percent(x.succeeded, x.jobs)}</TableCell><TableCell>{x.interventions}</TableCell><TableCell>{x.cacheHits}</TableCell><TableCell className="pr-5">{count(x.tokens)}</TableCell></TableRow>)}</TableBody></Table>
          <p className="border-t px-5 py-3 text-xs leading-relaxed text-muted-foreground">Valid results means the answer matched its required format. Human agreement has not been evaluated.</p>
        </Panel>
        <Panel title={`Configuration history of ${f.id}`}>{history.map((h) => <Row key={h.id} label={`Version ${h.version}, ${when(h.createdAt, zone)}`}>{h.threshold.toFixed(2)}, {h.model}. {h.reason}</Row>)}</Panel>
      </Stack>
      <Stack>
        <Panel title={`${f.id} ${f.name}`} aside={<Tag tone={f.implemented ? "ok" : "plain"}>{f.implemented ? "Built" : "Planned"}</Tag>}>
          <Row label="Module">{f.module}</Row><Row label="Tier">{f.tier}</Row><Row label="Trigger">{f.trigger}</Row><Row label="Output">{f.outputType}</Row><Row label="Human gate">{f.humanGate}</Row><Row label="Average confidence">{f.confidence === null ? "No results" : f.confidence.toFixed(2)}</Row><Row label="Estimated cost">${f.cost.toFixed(4)}</Row><Row label="Configuration">Version {f.configVersion}</Row>
          <ActionForm key={`${f.id}-${f.configVersion}`} action={configureFunction} hidden={{ functionId: f.id }} submit="Save new version" className="mt-4 grid gap-3">
            <Field label="Confidence threshold" name="threshold" type="number" min="0" max="1" step="0.01" defaultValue={f.threshold} required /><Field label="Model" name="model" readOnly={f.id === "AG-02"} hint={f.id === "AG-02" ? "Matching uses the embedding model from the environment settings." : undefined} defaultValue={f.model} maxLength={100} required /><Area id="config-reason" label="Reason" name="reason" maxLength={500} hint="Saved results keep the version they used." required />
          </ActionForm>
        </Panel>
        <Panel title="Monthly token budget">
          <Row label="Used this month">{count(usage.used)}</Row><Row label="Budget">{count(usage.budget)}</Row>
          <progress className="mt-3 h-2 w-full accent-primary" max={usage.budget || 1} value={Math.min(usage.used, usage.budget || 1)} aria-label="Share of the monthly token budget used" />
          <ActionForm key={usage.budget} action={setBudget} submit="Change budget" variant="outline" className="mt-4 grid gap-3"><Field label="New monthly budget" name="tokens" type="number" min="0" step="1" defaultValue={usage.budget} required /><Area id="budget-reason" label="Reason" name="reason" maxLength={500} required /></ActionForm>
        </Panel>
      </Stack>
    </Columns>
  </>;
}

async function Calls({ zone }: { zone: string }) {
  const calls = await db.aiCall.findMany({ orderBy: { startedAt: "desc" }, take: 50, include: { account: { select: { displayName: true } } } });
  return <Panel title="Latest 50 calls" flush>{calls.length ? <Table><TableHeader><TableRow><TableHead className="pl-5">Started</TableHead><TableHead>Function</TableHead><TableHead>Provider</TableHead><TableHead>Requested by</TableHead><TableHead>Outcome</TableHead><TableHead>Confidence</TableHead><TableHead>Attempts</TableHead><TableHead>Tokens</TableHead><TableHead className="pr-5">Human outcome</TableHead></TableRow></TableHeader>
    <TableBody>{calls.map((c) => <TableRow key={c.id}><TableCell className="pl-5">{when(c.startedAt, zone)}</TableCell><TableCell>{c.functionId}, version {c.configVersion}</TableCell><TableCell>{c.provider === "offline-rules" ? <Tag>Offline rules</Tag> : <span>{c.provider}<small className="block text-muted-foreground">{c.model}</small></span>}</TableCell><TableCell>{c.account.displayName}</TableCell><TableCell><Status value={c.status} />{c.cacheHit && <small className="ml-2 text-muted-foreground">From cache</small>}{c.error && <small className="block text-muted-foreground">{c.error}</small>}</TableCell><TableCell>{c.confidence === null ? "None" : `${c.confidence.toFixed(2)} of ${c.threshold.toFixed(2)} needed`}</TableCell><TableCell>{c.attempts}</TableCell><TableCell>{count(c.inputTokens + c.outputTokens)}</TableCell><TableCell className="pr-5">{c.humanOutcome ?? "Not recorded"}</TableCell></TableRow>)}</TableBody></Table>
    : <Empty title="No AI call yet">Calls appear here when a Client generates a PRD or runs matching.</Empty>}</Panel>;
}

async function Audit({ adminId, purpose, action, zone }: { adminId: string; purpose: string; action: string; zone: string }) {
  const actions = (await db.auditEvent.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } })).map((e) => e.action);
  const options: [string, string][] = [["", "All actions"], ...actions.map((x): [string, string] => [x, words(x.toLowerCase().replaceAll("_", " "))])];
  const events = purpose ? await inspectAudit(adminId, purpose, action || undefined) : null;
  return <Columns>
    <Panel title={events ? `${events.length} latest events` : "Audit history"} flush>{!events ? <Empty title="State your purpose first">Audit history opens after you enter why you need it. The access is recorded.</Empty>
      : <Table><TableHeader><TableRow><TableHead className="pl-5">Time</TableHead><TableHead>Action</TableHead><TableHead>Target</TableHead><TableHead>Outcome</TableHead><TableHead className="pr-5">Reason</TableHead></TableRow></TableHeader>
        <TableBody>{events.map((e) => <TableRow key={e.id}><TableCell className="pl-5">{when(e.at, zone)}</TableCell><TableCell>{words(e.action.toLowerCase().replaceAll("_", " "))}</TableCell><TableCell>{e.targetType}<small className="block text-muted-foreground">{e.targetId}</small></TableCell><TableCell>{words(e.outcome)}</TableCell><TableCell className="max-w-64 pr-5 break-words whitespace-normal">{e.reason}</TableCell></TableRow>)}</TableBody></Table>}</Panel>
    <Stack>
      <Panel title="Open history"><form className="grid gap-4"><input type="hidden" name="tab" value="audit" /><Field id="view-purpose" label="Purpose" name="purpose" defaultValue={purpose} maxLength={300} required /><Choice id="view-action" label="Action" name="action" defaultValue={action} options={options} /><Button type="submit" className="w-fit">Open history</Button></form></Panel>
      <Panel title="Export CSV"><form method="post" action="/audit-export" className="grid gap-4"><Field id="export-purpose" label="Purpose" name="purpose" maxLength={300} hint="Up to 5,000 rows. Passwords, links and evidence files are never included." required /><Choice id="export-action" label="Action" name="action" options={options} /><Button type="submit" variant="outline" className="w-fit">Export CSV</Button></form></Panel>
    </Stack>
  </Columns>;
}

export default async function AiPage({ searchParams }: { searchParams: Promise<{ tab?: string; fn?: string; purpose?: string; action?: string }> }) {
  const admin = await requireAdmin(), query = await searchParams, zone = admin.timezone;
  const tab = TABS.find((t) => t === query.tab) ?? "registry";
  return <>
    <PageHead title="AI registry and governance" sub="Twelve fixed functions share one AI service. Configuration changes, calls and audit access are recorded." />
    <TabLinks label="AI and audit views" path="/admin/ai" current={tab} tabs={[["registry", "Registry"], ["calls", "Call history"], ["audit", "Audit history"]]} />
    {tab === "registry" ? <Registry selected={String(query.fn ?? "")} zone={zone} /> : tab === "calls" ? <Calls zone={zone} /> : <Audit adminId={admin.id} purpose={String(query.purpose ?? "").trim()} action={String(query.action ?? "")} zone={zone} />}
  </>;
}
