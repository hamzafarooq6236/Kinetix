"use client";

import { CheckCircle2, CircleAlert, Plus, Trash2 } from "lucide-react";
import {
  MAX_MILESTONES,
  type MilestonePlanCheck,
  type PrdMilestone,
  formatPaisa,
  formatPkr,
  parsePkrToPaisa,
} from "@/server/rules/scoping";
import {
  FIELD_CLASS,
  HINT_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "./field-styles";

export interface MilestoneRowState {
  milestone: PrdMilestone;
  /** What the Client typed in the PKR box; parsed to integer paisa on every change. */
  amountText: string;
}

interface MilestoneBuilderProps {
  rows: readonly MilestoneRowState[];
  check: MilestonePlanCheck;
  deadline: string | null;
  disabled: boolean;
  onChange: (rows: MilestoneRowState[]) => void;
}

export function amountTextError(text: string): string | null {
  if (text.trim() === "") return null;
  const parsed = parsePkrToPaisa(text);
  return parsed.ok ? null : parsed.reason;
}

export function MilestoneBuilder({
  rows,
  check,
  deadline,
  disabled,
  onChange,
}: MilestoneBuilderProps) {
  const update = (index: number, next: Partial<MilestoneRowState>) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...next } : row)));
  };

  const updateMilestone = (index: number, patch: Partial<PrdMilestone>) => {
    const row = rows[index]!;
    update(index, { milestone: { ...row.milestone, ...patch } });
  };

  const setAmountText = (index: number, text: string) => {
    const parsed = text.trim() === "" ? null : parsePkrToPaisa(text);
    update(index, {
      amountText: text,
      milestone: {
        ...rows[index]!.milestone,
        amountPaisa: parsed && parsed.ok ? parsed.paisa : null,
      },
    });
  };

  const addRow = () => {
    onChange([
      ...rows,
      {
        amountText: "",
        milestone: { title: "", amountPaisa: null, dueDate: null, acceptanceCriteria: "" },
      },
    ]);
  };

  const removeRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index));
  };

  // Per-row errors only; "missing" fields are summarised once in the footer.
  const rowIssues = (index: number) =>
    check.issues.filter(
      (issue) =>
        issue.milestoneIndex === index &&
        (issue.code === "MILESTONE_AMOUNT_NOT_POSITIVE" ||
          issue.code === "MILESTONE_DATE_AFTER_DEADLINE"),
    );
  const incompleteRows = new Set(
    check.issues
      .filter(
        (issue) =>
          issue.milestoneIndex !== undefined &&
          (issue.code === "MILESTONE_TITLE_MISSING" ||
            issue.code === "MILESTONE_AMOUNT_MISSING" ||
            issue.code === "MILESTONE_DATE_MISSING"),
      )
      .map((issue) => issue.milestoneIndex),
  ).size;

  const planIssues = check.issues.filter((issue) => issue.milestoneIndex === undefined);
  const sumLine =
    check.budgetPaisa === null
      ? `Milestones total ${formatPkr(check.sumPaisa)}. Set a budget to check the sum.`
      : `Milestones total ${formatPkr(check.sumPaisa)} of the ${formatPkr(check.budgetPaisa)} budget.`;

  return (
    <div className="@container rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]">
      <div
        aria-hidden="true"
        className="hidden grid-cols-[2.25rem_minmax(0,1fr)_9.5rem_9.5rem_2.5rem] gap-3 border-b border-[var(--color-hairline)] px-4 py-2.5 text-xs text-[var(--color-muted)] @xl:grid"
      >
        <span>#</span>
        <span>Milestone</span>
        <span className="text-right">PKR</span>
        <span>Due</span>
        <span />
      </div>

      {rows.length === 0 ? (
        <p className="px-4 py-5 text-sm text-[var(--color-muted)]">
          No milestones yet. Split the budget into paid stages, each with a due date.
        </p>
      ) : (
        <ol className="divide-y divide-[var(--color-hairline)]">
          {rows.map((row, index) => {
            const label = `Milestone ${index + 1}`;
            const amountError = amountTextError(row.amountText);
            const issues = rowIssues(index);
            const describedBy = `milestone-${index}-status`;
            return (
              <li key={index} className="px-3 py-3.5 sm:px-4">
                <fieldset disabled={disabled} className="min-w-0">
                  <legend className="sr-only">{label}</legend>
                  <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_2.25rem] gap-x-2 sm:gap-x-3 gap-y-2.5 @xl:grid-cols-[2.25rem_minmax(0,1fr)_9.5rem_9.5rem_2.5rem] @xl:items-start">
                    <span className="pt-2 text-xs text-[var(--color-muted)]" aria-hidden="true">
                      M{index + 1}
                    </span>
                    <div className="min-w-0">
                      <label htmlFor={`milestone-${index}-title`} className="sr-only">
                        {label} title
                      </label>
                      <input
                        id={`milestone-${index}-title`}
                        type="text"
                        value={row.milestone.title}
                        maxLength={140}
                        placeholder="e.g. Discovery & data model"
                        onChange={(event) => updateMilestone(index, { title: event.target.value })}
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="col-span-2 col-start-2 @xl:col-span-1 @xl:col-start-auto">
                      <label
                        htmlFor={`milestone-${index}-amount`}
                        className="mb-1 block text-xs text-[var(--color-muted)] @xl:sr-only"
                      >
                        {label} amount (PKR)
                      </label>
                      <input
                        id={`milestone-${index}-amount`}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={row.amountText}
                        placeholder="0.00"
                        aria-invalid={amountError ? true : undefined}
                        aria-describedby={describedBy}
                        onChange={(event) => setAmountText(index, event.target.value)}
                        onBlur={() => {
                          if (row.milestone.amountPaisa !== null) {
                            update(index, { amountText: formatPaisa(row.milestone.amountPaisa) });
                          }
                        }}
                        className={`${FIELD_CLASS} text-right tabular-nums`}
                      />
                    </div>
                    <div className="col-span-2 col-start-2 @xl:col-span-1 @xl:col-start-auto">
                      <label
                        htmlFor={`milestone-${index}-due`}
                        className="mb-1 block text-xs text-[var(--color-muted)] @xl:sr-only"
                      >
                        {label} due date
                      </label>
                      <input
                        id={`milestone-${index}-due`}
                        type="date"
                        value={row.milestone.dueDate ?? ""}
                        max={deadline ?? undefined}
                        aria-describedby={describedBy}
                        aria-invalid={
                          issues.some((issue) => issue.code === "MILESTONE_DATE_AFTER_DEADLINE")
                            ? true
                            : undefined
                        }
                        onChange={(event) =>
                          updateMilestone(index, { dueDate: event.target.value || null })
                        }
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="col-start-3 row-start-1 flex justify-end @xl:col-start-auto @xl:row-start-auto">
                      <button
                        type="button"
                        onClick={() => removeRow(index)}
                        aria-label={`Remove ${label}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-fail-surface)] hover:text-[var(--color-fail)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="col-span-2 col-start-2 @xl:col-span-3">
                      <label
                        htmlFor={`milestone-${index}-criteria`}
                        className="mb-1 block text-xs text-[var(--color-muted)]"
                      >
                        {label} is accepted when…
                      </label>
                      <textarea
                        id={`milestone-${index}-criteria`}
                        rows={2}
                        maxLength={2000}
                        value={row.milestone.acceptanceCriteria}
                        onChange={(event) =>
                          updateMilestone(index, { acceptanceCriteria: event.target.value })
                        }
                        className={FIELD_CLASS}
                      />
                    </div>
                  </div>
                  <div id={describedBy} className="pl-[2.25rem] sm:pl-[3rem]">
                    {amountError ? (
                      <p className="mt-1.5 text-xs text-[var(--color-fail)]">{amountError}</p>
                    ) : null}
                    {issues.map((issue) => (
                        <p key={issue.code} className="mt-1.5 text-xs text-[var(--color-fail)]">
                          {issue.message}
                        </p>
                      ))}
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-col gap-3 border-t border-[var(--color-hairline)] px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
        <div aria-live="polite" className="min-w-0 text-[13px]">
          {check.ok ? (
            <p className="flex items-start gap-1.5 text-[var(--color-ok)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Sum {formatPkr(check.sumPaisa)} equals the budget to the paisa · every
                date is on or before {deadline}.
              </span>
            </p>
          ) : (
            <div className="space-y-1">
              <p className="flex items-start gap-1.5 text-[var(--color-ink)]">
                <CircleAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warn)]"
                  aria-hidden="true"
                />
                <span>{sumLine}</span>
              </p>
              {planIssues.map((issue) => (
                <p key={issue.code} className="pl-5.5 text-xs text-[var(--color-warn)]">
                  {issue.message}
                </p>
              ))}
              {incompleteRows > 0 ? (
                <p className="pl-5.5 text-xs text-[var(--color-warn)]">
                  {incompleteRows === 1
                    ? "1 milestone still needs a title, amount or due date."
                    : `${incompleteRows} milestones still need a title, amount or due date.`}
                </p>
              ) : null}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={addRow}
          disabled={disabled || rows.length >= MAX_MILESTONES}
          className={`${SECONDARY_BUTTON_CLASS} shrink-0`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add milestone
        </button>
      </div>
      {rows.length >= MAX_MILESTONES ? (
        <p className={`${HINT_CLASS} px-4 pb-3`}>
          A PRD can hold up to {MAX_MILESTONES} milestones.
        </p>
      ) : null}
    </div>
  );
}
