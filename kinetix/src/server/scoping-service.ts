import "server-only";
import { z } from "zod";
import type { Prisma, PrdVersionStatus } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit-service";
import { db } from "@/server/infra/db";
import {
  OnboardingServiceError,
  verifyCanCreateOrPublishPrd,
} from "@/server/onboarding-service";
import {
  type CanvasSectionSummary,
  EMPTY_PRD_CONTENT,
  type MilestonePlanCheck,
  PRD_TITLE_MAX_LENGTH,
  type PrdContent,
  type PrdContentDiff,
  ScopingRuleError,
  checkMilestonePlan,
  coerceStoredPrdContent,
  diffPrdContent,
  parsePrdContent,
  prdContentEquals,
  summarizeCanvasSections,
} from "@/server/rules/scoping";

/**
 * ScopeScribe canvas service (Module 2, Ticket #12).
 *
 * Seams for later tickets:
 * - #13 AG-01 "Adopt into Draft" -> `patchProjectDraft()`
 * - #14 CAP-01 readiness / #15 CAP-02 budget realism -> `getOwnedPrdDraft()` (adopted content only)
 * - #16 publication & screening -> `PrdVersion.status` + `PrdVersion_one_published` index;
 *   `savePrdVersion()` is also how a held version is forked into v(n+1).
 */

export type ScopingServiceErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "PRD_GATE_LOCKED"
  | "PROJECT_NOT_FOUND"
  | "VERSION_NOT_FOUND"
  | "INVALID_INPUT"
  | "INVALID_PRD_CONTENT"
  | "DRAFT_CONFLICT"
  | "NO_CHANGES";

export class ScopingServiceError extends Error {
  readonly code: ScopingServiceErrorCode;
  readonly status: number;
  readonly gateCode?: string;

  constructor(
    code: ScopingServiceErrorCode,
    status: number,
    message: string,
    opts?: { gateCode?: string },
  ) {
    super(message);
    this.name = "ScopingServiceError";
    this.code = code;
    this.status = status;
    this.gateCode = opts?.gateCode;
  }
}

export interface PrdVersionSummaryDto {
  id: string;
  number: number;
  status: PrdVersionStatus;
  createdAt: string;
}

export interface PrdVersionDto extends PrdVersionSummaryDto {
  content: PrdContent;
}

export interface ProjectStudioDto {
  project: {
    id: string;
    title: string;
    createdAt: string;
    updatedAt: string;
  };
  draft: PrdContent;
  draftRevision: number;
  versions: PrdVersionSummaryDto[];
  latestVersionNumber: number | null;
  draftMatchesLatestVersion: boolean;
  milestoneCheck: MilestonePlanCheck;
  sections: CanvasSectionSummary[];
}

export interface ProjectListItemDto {
  id: string;
  title: string;
  updatedAt: string;
  latestVersionNumber: number | null;
  latestVersionStatus: PrdVersionStatus | null;
  milestonePlanOk: boolean;
}

export interface OwnedPrdDraft {
  projectId: string;
  draft: PrdContent;
  draftRevision: number;
  latestVersion: PrdVersionDto | null;
}

export interface SavePrdVersionResult {
  version: PrdVersionDto;
  studio: ProjectStudioDto;
}

export interface PrdVersionComparisonDto {
  projectId: string;
  from: PrdVersionSummaryDto;
  to: PrdVersionSummaryDto;
  diff: PrdContentDiff;
}

const createProjectSchema = z
  .object({ title: z.string().max(PRD_TITLE_MAX_LENGTH * 2) })
  .strict();

const revisionSchema = z.number().int().min(0);

const saveDraftSchema = z
  .object({ content: z.unknown(), expectedRevision: revisionSchema })
  .strict();

const saveVersionSchema = z.object({ expectedRevision: revisionSchema }).strict();

function toJson(content: PrdContent): Prisma.InputJsonValue {
  return content as unknown as Prisma.InputJsonValue;
}

function parseContentOrThrow(raw: unknown): PrdContent {
  try {
    return parsePrdContent(raw);
  } catch (error) {
    if (error instanceof ScopingRuleError) {
      throw new ScopingServiceError("INVALID_PRD_CONTENT", 400, error.message);
    }
    throw error;
  }
}

function invalidInput(message: string): never {
  throw new ScopingServiceError("INVALID_INPUT", 400, message);
}

async function assertPrdGate(accountId: string): Promise<void> {
  let gate;
  try {
    gate = await verifyCanCreateOrPublishPrd(accountId);
  } catch (error) {
    if (error instanceof OnboardingServiceError) {
      throw new ScopingServiceError("ACCOUNT_NOT_FOUND", 404, "Account not found.");
    }
    throw error;
  }
  if (!gate.allowed) {
    throw new ScopingServiceError("PRD_GATE_LOCKED", 403, gate.message, {
      gateCode: gate.code,
    });
  }
}

function projectNotFound(): never {
  throw new ScopingServiceError(
    "PROJECT_NOT_FOUND",
    404,
    "Project not found.",
  );
}

type VersionRow = {
  id: string;
  number: number;
  status: PrdVersionStatus;
  createdAt: Date;
  content: Prisma.JsonValue;
};

function toVersionSummary(row: Omit<VersionRow, "content">): PrdVersionSummaryDto {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

function toVersionDto(row: VersionRow): PrdVersionDto {
  return { ...toVersionSummary(row), content: coerceStoredPrdContent(row.content) };
}

type ProjectWithVersions = {
  id: string;
  title: string;
  draft: Prisma.JsonValue;
  draftRevision: number;
  createdAt: Date;
  updatedAt: Date;
  versions: VersionRow[];
};

const studioInclude = {
  versions: {
    orderBy: { number: "asc" },
    select: { id: true, number: true, status: true, createdAt: true, content: true },
  },
} as const;

function buildStudio(project: ProjectWithVersions): ProjectStudioDto {
  const draft = coerceStoredPrdContent(project.draft);
  const latest = project.versions[project.versions.length - 1] ?? null;
  return {
    project: {
      id: project.id,
      title: project.title,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    },
    draft,
    draftRevision: project.draftRevision,
    versions: project.versions.map(toVersionSummary),
    latestVersionNumber: latest?.number ?? null,
    draftMatchesLatestVersion:
      latest !== null && prdContentEquals(draft, coerceStoredPrdContent(latest.content)),
    milestoneCheck: checkMilestonePlan(draft),
    sections: summarizeCanvasSections(draft),
  };
}

async function loadOwnedProject(
  accountId: string,
  projectId: string,
): Promise<ProjectWithVersions> {
  if (typeof projectId !== "string" || projectId.length === 0 || projectId.length > 64) {
    projectNotFound();
  }
  const project = await db.project.findFirst({
    where: { id: projectId, ownerId: accountId },
    include: studioInclude,
  });
  if (!project) projectNotFound();
  return project;
}

/** Creates a Client-owned project with an empty PRD draft. Requires the Client PRD gate (#7). */
export async function createProject(
  accountId: string,
  input: unknown,
): Promise<ProjectStudioDto> {
  const parsed = createProjectSchema.safeParse(input);
  if (!parsed.success) invalidInput("Provide a project title.");
  const title = parsed.data.title.trim().replace(/\s+/g, " ");
  if (title.length === 0 || title.length > PRD_TITLE_MAX_LENGTH) {
    invalidInput(`Project titles must be 1–${PRD_TITLE_MAX_LENGTH} characters.`);
  }

  await assertPrdGate(accountId);

  const draft: PrdContent = { ...EMPTY_PRD_CONTENT, requiredSkills: [], milestones: [], title };

  const project = await db.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: { ownerId: accountId, title, draft: toJson(draft) },
      include: studioInclude,
    });
    await recordAuditEvent(
      {
        actorId: accountId,
        action: AUDIT_ACTIONS.PROJECT_CREATED,
        targetType: "Project",
        targetId: created.id,
        detail: { title },
      },
      tx,
    );
    return created;
  });

  return buildStudio(project);
}

/** The Client's own projects, newest activity first. */
export async function listOwnedProjects(
  accountId: string,
): Promise<ProjectListItemDto[]> {
  const projects = await db.project.findMany({
    where: { ownerId: accountId },
    orderBy: { updatedAt: "desc" },
    include: {
      versions: {
        orderBy: { number: "desc" },
        take: 1,
        select: { number: true, status: true },
      },
    },
  });
  return projects.map((project) => {
    const latest = project.versions[0] ?? null;
    return {
      id: project.id,
      title: project.title,
      updatedAt: project.updatedAt.toISOString(),
      latestVersionNumber: latest?.number ?? null,
      latestVersionStatus: latest?.status ?? null,
      milestonePlanOk: checkMilestonePlan(coerceStoredPrdContent(project.draft)).ok,
    };
  });
}

/** Full Studio state for the owning Client. Non-owners always get PROJECT_NOT_FOUND. */
export async function getProjectStudio(
  accountId: string,
  projectId: string,
): Promise<ProjectStudioDto> {
  return buildStudio(await loadOwnedProject(accountId, projectId));
}

async function writeDraft(
  accountId: string,
  projectId: string,
  content: PrdContent,
  expectedRevision: number | null,
): Promise<ProjectStudioDto> {
  // Ownership first so non-owners always see PROJECT_NOT_FOUND, never gate details.
  const current = await loadOwnedProject(accountId, projectId);
  await assertPrdGate(accountId);
  const revision = expectedRevision ?? current.draftRevision;

  const result = await db.project.updateMany({
    where: { id: projectId, ownerId: accountId, draftRevision: revision },
    data: {
      draft: toJson(content),
      title: content.title || current.title,
      draftRevision: { increment: 1 },
    },
  });
  if (result.count === 0) {
    throw new ScopingServiceError(
      "DRAFT_CONFLICT",
      409,
      "This draft was changed elsewhere. Reload to see the latest version before saving.",
    );
  }
  return buildStudio(await loadOwnedProject(accountId, projectId));
}

/**
 * Replaces the working draft. `expectedRevision` must equal the revision the Client
 * loaded, so a stale tab can never silently overwrite newer work.
 */
export async function saveProjectDraft(
  accountId: string,
  projectId: string,
  input: unknown,
): Promise<ProjectStudioDto> {
  const parsed = saveDraftSchema.safeParse(input);
  if (!parsed.success) {
    invalidInput("Provide the PRD content and the draft revision you edited.");
  }
  const content = parseContentOrThrow(parsed.data.content);
  return writeDraft(accountId, projectId, content, parsed.data.expectedRevision);
}

/**
 * Merges a partial PRD into the draft (seam for #13 "Adopt into Draft").
 * The merged document is fully re-validated; omit `expectedRevision` to apply to the latest draft.
 */
export async function patchProjectDraft(
  accountId: string,
  projectId: string,
  patch: Partial<PrdContent>,
  opts: { expectedRevision?: number } = {},
): Promise<ProjectStudioDto> {
  const current = await loadOwnedProject(accountId, projectId);
  const merged = parseContentOrThrow({
    ...coerceStoredPrdContent(current.draft),
    ...patch,
  });
  return writeDraft(
    accountId,
    projectId,
    merged,
    opts.expectedRevision ?? current.draftRevision,
  );
}

/** Adopted draft + latest saved version, for CAP-01/CAP-02 (#14/#15). Owner only. */
export async function getOwnedPrdDraft(
  accountId: string,
  projectId: string,
): Promise<OwnedPrdDraft> {
  const project = await loadOwnedProject(accountId, projectId);
  const latest = project.versions[project.versions.length - 1] ?? null;
  return {
    projectId: project.id,
    draft: coerceStoredPrdContent(project.draft),
    draftRevision: project.draftRevision,
    latestVersion: latest ? toVersionDto(latest) : null,
  };
}

/**
 * Freezes the current draft into the next immutable PRD version (v1, v2, ...).
 * Serialised per project with an advisory lock; audited as PRD_VERSION_SAVED.
 */
export async function savePrdVersion(
  accountId: string,
  projectId: string,
  input: unknown,
): Promise<SavePrdVersionResult> {
  const parsed = saveVersionSchema.safeParse(input);
  if (!parsed.success) invalidInput("Provide the draft revision you are saving.");
  await loadOwnedProject(accountId, projectId);
  await assertPrdGate(accountId);

  const created = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prd:${projectId}`}))`;

    const project = await tx.project.findFirst({
      where: { id: projectId, ownerId: accountId },
      select: {
        id: true,
        draft: true,
        draftRevision: true,
        versions: {
          orderBy: { number: "desc" },
          take: 1,
          select: { number: true, content: true },
        },
      },
    });
    if (!project) projectNotFound();

    if (project.draftRevision !== parsed.data.expectedRevision) {
      throw new ScopingServiceError(
        "DRAFT_CONFLICT",
        409,
        "Save your latest edits before saving a version.",
      );
    }

    const draft = coerceStoredPrdContent(project.draft);
    const latest = project.versions[0] ?? null;
    if (latest && prdContentEquals(draft, coerceStoredPrdContent(latest.content))) {
      throw new ScopingServiceError(
        "NO_CHANGES",
        409,
        `Nothing has changed since v${latest.number}.`,
      );
    }

    const number = (latest?.number ?? 0) + 1;
    const version = await tx.prdVersion.create({
      data: { projectId, number, content: toJson(draft) },
    });
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: new Date() },
    });
    await recordAuditEvent(
      {
        actorId: accountId,
        action: AUDIT_ACTIONS.PRD_VERSION_SAVED,
        targetType: "PrdVersion",
        targetId: version.id,
        detail: {
          projectId,
          number,
          milestonePlanOk: checkMilestonePlan(draft).ok,
        },
      },
      tx,
    );
    return version;
  });

  return {
    version: toVersionDto(created),
    studio: await getProjectStudio(accountId, projectId),
  };
}

/** A single saved version of an owned project. */
export async function getPrdVersion(
  accountId: string,
  projectId: string,
  number: number,
): Promise<PrdVersionDto> {
  const project = await loadOwnedProject(accountId, projectId);
  const row = project.versions.find((version) => version.number === number);
  if (!row) {
    throw new ScopingServiceError("VERSION_NOT_FOUND", 404, `Version v${number} does not exist.`);
  }
  return toVersionDto(row);
}

/** Field-by-field diff between two saved versions of an owned project (e.g. v1 -> v2). */
export async function comparePrdVersions(
  accountId: string,
  projectId: string,
  fromNumber: number,
  toNumber: number,
): Promise<PrdVersionComparisonDto> {
  const project = await loadOwnedProject(accountId, projectId);
  const find = (number: number) => {
    const row = Number.isInteger(number)
      ? project.versions.find((version) => version.number === number)
      : undefined;
    if (!row) {
      throw new ScopingServiceError(
        "VERSION_NOT_FOUND",
        404,
        `Version v${number} does not exist.`,
      );
    }
    return row;
  };
  const from = find(fromNumber);
  const to = find(toNumber);
  return {
    projectId: project.id,
    from: toVersionSummary(from),
    to: toVersionSummary(to),
    diff: diffPrdContent(
      coerceStoredPrdContent(from.content),
      coerceStoredPrdContent(to.content),
    ),
  };
}
