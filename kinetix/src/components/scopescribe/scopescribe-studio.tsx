"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { GitCommitHorizontal, Lock, RotateCcw, Save } from "lucide-react";
import { GateSpineShell } from "@/components/workspace/gate-spine-shell";
import {
  type CanvasSectionId,
  MAX_REQUIRED_SKILLS,
  MAX_REVISION_ALLOWANCE,
  PRD_CATEGORIES,
  PRD_FIELD_LABELS,
  type PrdContent,
  type PrdTextSectionKey,
  checkMilestonePlan,
  formatPaisa,
  formatPkr,
  parsePkrToPaisa,
  prdContentEquals,
  summarizeCanvasSections,
} from "@/server/rules/scoping";
import type { ProjectStudioDto, SavePrdVersionResult } from "@/server/scoping-service";
import {
  FIELD_CLASS,
  HINT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "./field-styles";
import {
  MilestoneBuilder,
  type MilestoneRowState,
  amountTextError,
} from "./milestone-builder";
import { PrdVersionDiff } from "./prd-version-diff";

export interface ScopeScribeStudioSlots {
  /** Above the tabs: screening / remediation banners (#16). */
  banner?: ReactNode;
  /** Beside the tabs: CAP-01 clarity / CAP-02 budget realism badges (#14, #15). */
  indicators?: ReactNode;
  /** 360px right column: AG-01 interview rail and checklist inspector (#13, #14). */
  rail?: ReactNode;
}

export interface ScopeScribeStudioBridge {
  draftRevision: number;
  dirty: boolean;
  canEdit: boolean;
  /** Persists unsaved canvas edits if dirty and returns the latest revision, or null on failure. */
  ensureDraftSaved: () => Promise<number | null>;
  /** Applies a server-returned studio snapshot (e.g. after Adopt into Draft) into the canvas. */
  applyAdoptedStudio: (next: ProjectStudioDto, adoptedSection?: PrdTextSectionKey) => void;
}

const ScopeScribeStudioContext = createContext<ScopeScribeStudioBridge | null>(null);

export function useScopeScribeStudio(): ScopeScribeStudioBridge | null {
  return useContext(ScopeScribeStudioContext);
}

interface ScopeScribeStudioProps extends ScopeScribeStudioSlots {
  initialStudio: ProjectStudioDto;
  canEdit: boolean;
  lockedReason?: string | null;
}

type StudioTab = "canvas" | "versions";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving"; label: string }
  | { kind: "saved"; message: string }
  | { kind: "conflict"; message: string }
  | { kind: "error"; message: string };

interface CanvasState {
  content: PrdContent;
  skillsText: string;
  budgetText: string;
  milestoneRows: MilestoneRowState[];
}

function toCanvasState(content: PrdContent): CanvasState {
  return {
    content,
    skillsText: content.requiredSkills.join(", "),
    budgetText: content.budgetPaisa === null ? "" : formatPaisa(content.budgetPaisa),
    milestoneRows: content.milestones.map((milestone) => ({
      milestone,
      amountText: milestone.amountPaisa === null ? "" : formatPaisa(milestone.amountPaisa),
    })),
  };
}

function skillsFromText(text: string): string[] {
  return text
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean)
    .slice(0, MAX_REQUIRED_SKILLS);
}

const SECTION_ANCHORS: Record<CanvasSectionId, string> = {
  overview: "canvas-overview",
  scope: "canvas-scope",
  acceptance: "canvas-acceptance",
  budget: "canvas-budget",
  context: "canvas-context",
};

const TEXT_HINTS: Partial<Record<PrdTextSectionKey, string>> = {
  goals: "What problem does this solve, and what outcome counts as success?",
  targetUsers: "Who will use or benefit from the result?",
  deliverables: "One deliverable per line, e.g. Android POS app.",
  outOfScope: "What is explicitly not included.",
  acceptanceCriteria: "Observable conditions for accepting the whole project, one per line.",
  assumptions: "What you are assuming, and what could go wrong.",
};

function TextSection({
  field,
  value,
  rows = 3,
  onChange,
}: {
  field: PrdTextSectionKey;
  value: string;
  rows?: number;
  onChange: (field: PrdTextSectionKey, value: string) => void;
}) {
  const id = `prd-${field}`;
  const hint = TEXT_HINTS[field];
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {PRD_FIELD_LABELS[field]}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className={HINT_CLASS}>
          {hint}
        </p>
      ) : null}
      <textarea
        id={id}
        rows={rows}
        maxLength={4000}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(field, event.target.value)}
        className={`${FIELD_CLASS} mt-1.5 leading-relaxed`}
      />
    </div>
  );
}

function CanvasCard({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-20 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5"
    >
      <h2 id={`${id}-title`} className="text-[15px] font-medium text-[var(--color-rail)]">
        {title}
      </h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function ScopeScribeStudio({
  initialStudio,
  canEdit,
  lockedReason,
  banner,
  indicators,
  rail,
}: ScopeScribeStudioProps) {
  const [studio, setStudio] = useState<ProjectStudioDto>(initialStudio);
  const [canvas, setCanvas] = useState<CanvasState>(() => toCanvasState(initialStudio.draft));
  const [tab, setTab] = useState<StudioTab>("canvas");
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  const tabRefs = useRef<Record<StudioTab, HTMLButtonElement | null>>({
    canvas: null,
    versions: null,
  });

  const projectId = studio.project.id;
  const draft = canvas.content;
  const dirty = !prdContentEquals(draft, studio.draft);
  const milestoneCheck = useMemo(() => checkMilestonePlan(draft), [draft]);
  const sections = useMemo(() => summarizeCanvasSections(draft), [draft]);
  const sectionsDone = sections.filter((section) => section.done).length;
  const latestVersion = studio.latestVersionNumber;
  const nextVersion = (latestVersion ?? 0) + 1;
  const budgetError = amountTextError(canvas.budgetText);
  const busy = saveState.kind === "saving";
  // Fields stay editable while a save is in flight; see applyServerStudio.
  const editable = canEdit;
  const versionUpToDate = !dirty && studio.draftMatchesLatestVersion;

  const updateContent = (patch: Partial<PrdContent>) => {
    setCanvas((current) => ({ ...current, content: { ...current.content, ...patch } }));
  };

  const onTextChange = (field: PrdTextSectionKey, value: string) => updateContent({ [field]: value });

  const onMilestonesChange = (rows: MilestoneRowState[]) => {
    setCanvas((current) => ({
      ...current,
      milestoneRows: rows,
      content: { ...current.content, milestones: rows.map((row) => row.milestone) },
    }));
  };

  /**
   * Adopts the server's studio state. When `sent` is given, the canvas is only replaced
   * if the Client has not typed anything since that request left, so no edit is lost.
   */
  const applyServerStudio = useCallback((next: ProjectStudioDto, sent?: PrdContent) => {
    setStudio(next);
    setCanvas((current) =>
      sent === undefined || prdContentEquals(current.content, sent)
        ? toCanvasState(next.draft)
        : current,
    );
  }, []);

  const persistDraft = useCallback(async (): Promise<ProjectStudioDto | null> => {
    const sent = canvas.content;
    const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: sent, expectedRevision: studio.draftRevision }),
    });
    const body = await response.json().catch(() => null);
    if (response.status === 409) {
      setSaveState({
        kind: "conflict",
        message: body?.error?.message ?? "This draft changed elsewhere. Reload before saving.",
      });
      return null;
    }
    if (!response.ok) {
      setSaveState({
        kind: "error",
        message: body?.error?.message ?? "The draft could not be saved. Try again.",
      });
      return null;
    }
    const next = body as ProjectStudioDto;
    applyServerStudio(next, sent);
    return next;
  }, [applyServerStudio, canvas.content, projectId, studio.draftRevision]);

  const saveDraft = useCallback(async () => {
    if (!canEdit || busy) return;
    if (budgetError) {
      setSaveState({ kind: "error", message: `Budget: ${budgetError}` });
      return;
    }
    setSaveState({ kind: "saving", label: "Saving draft…" });
    try {
      const next = await persistDraft();
      if (next) setSaveState({ kind: "saved", message: "Draft saved." });
    } catch {
      setSaveState({ kind: "error", message: "The draft could not be saved. Check your connection." });
    }
  }, [budgetError, busy, canEdit, persistDraft]);

  const saveVersion = async () => {
    if (!canEdit || busy) return;
    if (budgetError) {
      setSaveState({ kind: "error", message: `Budget: ${budgetError}` });
      return;
    }
    setSaveState({ kind: "saving", label: `Saving v${nextVersion}…` });
    try {
      const sent = canvas.content;
      let revision = studio.draftRevision;
      if (dirty) {
        const saved = await persistDraft();
        if (!saved) return;
        revision = saved.draftRevision;
      }
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/versions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedRevision: revision }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setSaveState({
          kind: response.status === 409 && body?.error?.code === "DRAFT_CONFLICT" ? "conflict" : "error",
          message: body?.error?.message ?? "The version could not be saved.",
        });
        return;
      }
      const result = body as SavePrdVersionResult;
      applyServerStudio(result.studio, sent);
      setSaveState({
        kind: "saved",
        message: `Saved v${result.version.number}. It is now frozen; keep editing the draft for v${result.version.number + 1}.`,
      });
    } catch {
      setSaveState({ kind: "error", message: "The version could not be saved. Check your connection." });
    }
  };

  const ensureDraftSaved = useCallback(async (): Promise<number | null> => {
    if (!dirty) return studio.draftRevision;
    if (!canEdit || busy) return null;
    if (budgetError) {
      setSaveState({ kind: "error", message: `Budget: ${budgetError}` });
      return null;
    }
    setSaveState({ kind: "saving", label: "Saving draft…" });
    try {
      const next = await persistDraft();
      if (!next) return null;
      setSaveState({ kind: "saved", message: "Draft saved." });
      return next.draftRevision;
    } catch {
      setSaveState({
        kind: "error",
        message: "The draft could not be saved. Check your connection.",
      });
      return null;
    }
  }, [budgetError, busy, canEdit, dirty, persistDraft, studio.draftRevision]);

  const applyAdoptedStudio = useCallback(
    (next: ProjectStudioDto, adoptedSection?: PrdTextSectionKey) => {
      applyServerStudio(next);
      setSaveState({
        kind: "saved",
        message: adoptedSection
          ? `Adopted suggestion into ${PRD_FIELD_LABELS[adoptedSection]}.`
          : "Adopted suggestion into the draft.",
      });
    },
    [applyServerStudio],
  );

  const studioBridge = useMemo<ScopeScribeStudioBridge>(
    () => ({
      draftRevision: studio.draftRevision,
      dirty,
      canEdit,
      ensureDraftSaved,
      applyAdoptedStudio,
    }),
    [applyAdoptedStudio, canEdit, dirty, ensureDraftSaved, studio.draftRevision],
  );

  const reloadFromServer = async () => {
    setSaveState({ kind: "saving", label: "Reloading…" });
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("reload failed");
      applyServerStudio((await response.json()) as ProjectStudioDto);
      setSaveState({ kind: "saved", message: "Loaded the latest saved draft." });
    } catch {
      setSaveState({ kind: "error", message: "Could not reload the draft." });
    }
  };

  // Ctrl/Cmd+S saves the draft.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveDraft();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveDraft]);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next: StudioTab = tab === "canvas" ? "versions" : "canvas";
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const firstOpenSection = sections.findIndex((section) => !section.done);
  const headerMeta = [
    draft.category || "No category yet",
    draft.budgetPaisa !== null ? formatPkr(draft.budgetPaisa) : "No budget yet",
    draft.deadline ? `due ${draft.deadline}` : "No deadline yet",
  ].join(" · ");

  const statusText =
    saveState.kind === "saving"
      ? saveState.label
      : saveState.kind === "saved" || saveState.kind === "conflict" || saveState.kind === "error"
        ? saveState.message
        : dirty
          ? "Unsaved edits."
          : `Draft saved${latestVersion ? ` · latest version v${latestVersion}` : ""}.`;

  return (
    <ScopeScribeStudioContext.Provider value={studioBridge}>
      <GateSpineShell
      activeNav="projects"
      wide
      spineEyebrow={`PRD draft · ${latestVersion ? `v${latestVersion} saved` : "no versions yet"}`}
      spineTitle={`Canvas ${sectionsDone}/${sections.length}`}
      spineChip={
        dirty
          ? { label: "Unsaved edits", tone: "warn" }
          : milestoneCheck.ok
            ? { label: "Milestones balance", tone: "ok" }
            : { label: "Milestones open", tone: "neutral" }
      }
      steps={sections.map((section) => ({
        id: section.id,
        label: section.label,
        detail: `${section.filled}/${section.total} filled`,
        done: section.done,
      }))}
      currentStepIndex={firstOpenSection === -1 ? sections.length - 1 : firstOpenSection}
      progressPercent={(sectionsDone / sections.length) * 100}
      onStepClick={(index) => {
        const section = sections[index];
        if (!section) return;
        setTab("canvas");
        requestAnimationFrame(() => {
          const target = document.getElementById(SECTION_ANCHORS[section.id]);
          target?.scrollIntoView({ behavior: "smooth", block: "start" });
          target?.querySelector<HTMLElement>("input, textarea, select")?.focus({ preventScroll: true });
        });
      }}
      spineFooter={
        <div className="space-y-2 border-t border-[var(--color-hairline)] pt-4 text-xs leading-relaxed text-[var(--color-muted)]">
          <p>
            Sections show which canvas fields are filled. Saved versions are frozen and
            can be compared in the diff tab.
          </p>
          <Link href="/projects" className="font-medium text-[var(--color-accent)] hover:underline">
            All projects
          </Link>
        </div>
      }
    >
      <div className={rail ? "grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]" : ""}>
        <div className="min-w-0 space-y-5">
          <header>
            <p className="text-xs text-[var(--color-muted)]">{headerMeta}</p>
            <h1 className="mt-1 text-2xl leading-tight font-medium break-words text-[var(--color-rail)] sm:text-[28px]">
              {draft.title || studio.project.title}
            </h1>
          </header>

          {!canEdit ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-warn)]/30 bg-[var(--color-warn-surface)] p-4 text-sm text-[var(--color-ink)]"
            >
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warn)]" aria-hidden="true" />
              <p>{lockedReason ?? "Editing is locked for this account."} The draft is shown read-only.</p>
            </div>
          ) : null}

          {banner}

          {/* Save bar */}
          <div className="sticky top-0 z-20 -mx-4 border-b border-[var(--color-hairline)] bg-[var(--color-canvas)]/95 px-4 py-2 backdrop-blur sm:-mx-7 sm:px-7 md:top-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <p
                role="status"
                aria-live="polite"
                className={`min-w-0 flex-1 basis-full text-xs sm:basis-48 sm:text-[13px] ${
                  saveState.kind === "error" || saveState.kind === "conflict"
                    ? "text-[var(--color-fail)]"
                    : "text-[var(--color-muted)]"
                }`}
              >
                {statusText}
              </p>
              {saveState.kind === "conflict" ? (
                <button type="button" onClick={reloadFromServer} className={SECONDARY_BUTTON_CLASS}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reload
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void saveDraft()}
                disabled={!canEdit || busy || !dirty}
                className={SECONDARY_BUTTON_CLASS}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                Save draft
              </button>
              <button
                type="button"
                onClick={() => void saveVersion()}
                disabled={!canEdit || busy || versionUpToDate}
                className={PRIMARY_BUTTON_CLASS}
                title={versionUpToDate ? `Nothing has changed since v${latestVersion}.` : undefined}
              >
                <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                Save as v{nextVersion}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-hairline)]">
            <div role="tablist" aria-label="ScopeScribe views" className="flex gap-1">
              {(
                [
                  ["canvas", "Canvas"],
                  [
                    "versions",
                    studio.versions.length >= 2
                      ? `v${studio.versions[studio.versions.length - 2]!.number} → v${latestVersion} diff`
                      : "Versions",
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  ref={(node) => {
                    tabRefs.current[key] = node;
                  }}
                  id={`tab-${key}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  aria-controls={`panel-${key}`}
                  tabIndex={tab === key ? 0 : -1}
                  onClick={() => setTab(key)}
                  onKeyDown={onTabKeyDown}
                  className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${
                    tab === key
                      ? "border-[var(--color-accent)] text-[var(--color-rail)]"
                      : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {indicators ? <div className="flex flex-wrap gap-2 pb-2">{indicators}</div> : null}
          </div>

          <div
            id="panel-canvas"
            role="tabpanel"
            aria-labelledby="tab-canvas"
            hidden={tab !== "canvas"}
          >
            <fieldset disabled={!editable} className="min-w-0 space-y-5">
              <legend className="sr-only">PRD canvas</legend>

              <CanvasCard id={SECTION_ANCHORS.overview} title="Overview">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
                  <div>
                    <label htmlFor="prd-title" className={LABEL_CLASS}>
                      {PRD_FIELD_LABELS.title}
                    </label>
                    <input
                      id="prd-title"
                      type="text"
                      maxLength={140}
                      value={draft.title}
                      onChange={(event) => updateContent({ title: event.target.value })}
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                  </div>
                  <div>
                    <label htmlFor="prd-category" className={LABEL_CLASS}>
                      {PRD_FIELD_LABELS.category}
                    </label>
                    <select
                      id="prd-category"
                      value={draft.category}
                      onChange={(event) => updateContent({ category: event.target.value })}
                      className={`${FIELD_CLASS} mt-1.5`}
                    >
                      <option value="">Choose a category</option>
                      {PRD_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <TextSection field="goals" value={draft.goals} rows={4} onChange={onTextChange} />
                <TextSection field="targetUsers" value={draft.targetUsers} rows={2} onChange={onTextChange} />
              </CanvasCard>

              <CanvasCard id={SECTION_ANCHORS.scope} title="Scope">
                <TextSection field="deliverables" value={draft.deliverables} rows={4} onChange={onTextChange} />
                <TextSection field="outOfScope" value={draft.outOfScope} rows={3} onChange={onTextChange} />
                <div>
                  <label htmlFor="prd-skills" className={LABEL_CLASS}>
                    {PRD_FIELD_LABELS.requiredSkills}
                  </label>
                  <p id="prd-skills-hint" className={HINT_CLASS}>
                    Separate skills with commas, e.g. Kotlin, PostgreSQL.
                  </p>
                  <input
                    id="prd-skills"
                    type="text"
                    value={canvas.skillsText}
                    aria-describedby="prd-skills-hint"
                    onChange={(event) => {
                      const text = event.target.value;
                      setCanvas((current) => ({
                        ...current,
                        skillsText: text,
                        content: { ...current.content, requiredSkills: skillsFromText(text) },
                      }));
                    }}
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
                </div>
              </CanvasCard>

              <CanvasCard id={SECTION_ANCHORS.acceptance} title="Acceptance criteria">
                <TextSection
                  field="acceptanceCriteria"
                  value={draft.acceptanceCriteria}
                  rows={4}
                  onChange={onTextChange}
                />
                <p className={HINT_CLASS}>
                  Each milestone also carries its own acceptance criteria in the milestone
                  builder below.
                </p>
              </CanvasCard>

              <CanvasCard id={SECTION_ANCHORS.budget} title="Budget & milestones">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div>
                    <label htmlFor="prd-budget" className={LABEL_CLASS}>
                      {PRD_FIELD_LABELS.budgetPaisa}
                    </label>
                    <input
                      id="prd-budget"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="480,000"
                      value={canvas.budgetText}
                      aria-invalid={budgetError ? true : undefined}
                      aria-describedby="prd-budget-hint"
                      onChange={(event) => {
                        const text = event.target.value;
                        const parsed = text.trim() === "" ? null : parsePkrToPaisa(text);
                        setCanvas((current) => ({
                          ...current,
                          budgetText: text,
                          content: {
                            ...current.content,
                            budgetPaisa: parsed && parsed.ok ? parsed.paisa : null,
                          },
                        }));
                      }}
                      onBlur={() => {
                        if (canvas.content.budgetPaisa !== null) {
                          setCanvas((current) => ({
                            ...current,
                            budgetText: formatPaisa(current.content.budgetPaisa ?? 0),
                          }));
                        }
                      }}
                      className={`${FIELD_CLASS} mt-1.5 text-right tabular-nums`}
                    />
                    <p
                      id="prd-budget-hint"
                      className={budgetError ? "mt-1 text-xs text-[var(--color-fail)]" : HINT_CLASS}
                    >
                      {budgetError ?? "Exact to the paisa; up to two decimals."}
                    </p>
                  </div>
                  <div>
                    <label htmlFor="prd-deadline" className={LABEL_CLASS}>
                      {PRD_FIELD_LABELS.deadline}
                    </label>
                    <input
                      id="prd-deadline"
                      type="date"
                      value={draft.deadline ?? ""}
                      onChange={(event) => updateContent({ deadline: event.target.value || null })}
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                  </div>
                  <div>
                    <label htmlFor="prd-revisions" className={LABEL_CLASS}>
                      {PRD_FIELD_LABELS.revisionAllowance}
                    </label>
                    <input
                      id="prd-revisions"
                      type="number"
                      min={0}
                      max={MAX_REVISION_ALLOWANCE}
                      step={1}
                      value={draft.revisionAllowance ?? ""}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const value = Number(raw);
                        updateContent({
                          revisionAllowance:
                            raw === "" || !Number.isInteger(value)
                              ? null
                              : Math.min(MAX_REVISION_ALLOWANCE, Math.max(0, value)),
                        });
                      }}
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                  </div>
                </div>

                <div>
                  <h3 className="text-[13px] font-medium text-[var(--color-ink)]">
                    Milestones
                    {draft.budgetPaisa !== null ? (
                      <span className="font-normal text-[var(--color-muted)]">
                        {" "}
                        · {formatPkr(draft.budgetPaisa)} budget
                      </span>
                    ) : null}
                  </h3>
                  <div className="mt-2">
                    <MilestoneBuilder
                      rows={canvas.milestoneRows}
                      check={milestoneCheck}
                      deadline={draft.deadline}
                      disabled={!editable}
                      onChange={onMilestonesChange}
                    />
                  </div>
                </div>
              </CanvasCard>

              <CanvasCard id={SECTION_ANCHORS.context} title="Context">
                <TextSection field="assumptions" value={draft.assumptions} onChange={onTextChange} />
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <TextSection field="constraints" value={draft.constraints} rows={2} onChange={onTextChange} />
                  <TextSection
                    field="technicalEnvironment"
                    value={draft.technicalEnvironment}
                    rows={2}
                    onChange={onTextChange}
                  />
                  <TextSection field="dependencies" value={draft.dependencies} rows={2} onChange={onTextChange} />
                  <TextSection field="references" value={draft.references} rows={2} onChange={onTextChange} />
                  <TextSection field="communication" value={draft.communication} rows={2} onChange={onTextChange} />
                  <TextSection field="startWindow" value={draft.startWindow} rows={2} onChange={onTextChange} />
                </div>
              </CanvasCard>
            </fieldset>
          </div>

          <div
            id="panel-versions"
            role="tabpanel"
            aria-labelledby="tab-versions"
            hidden={tab !== "versions"}
          >
            <PrdVersionDiff projectId={projectId} versions={studio.versions} />
          </div>
        </div>

        {rail ? <aside aria-label="ScopeScribe assistant" className="min-w-0">{rail}</aside> : null}
      </div>
    </GateSpineShell>
    </ScopeScribeStudioContext.Provider>
  );
}
