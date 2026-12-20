"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import {
  Bell,
  CheckCircle2,
  Coins,
  ExternalLink,
  FileCheck2,
  FileText,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import {
  type GateSpineStep,
  GateSpineShell,
} from "@/components/workspace/gate-spine-shell";
import type {
  ListNotificationsResult,
  NotificationDto,
} from "@/server/notification-service";
import type {
  CompetenceEvidenceDto,
  OwnerVerificationState,
} from "@/server/verification-service";

interface VerificationWorkspaceProps {
  initialState: OwnerVerificationState;
  initialNotifications: ListNotificationsResult;
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-PK", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function identityPillClass(status: OwnerVerificationState["identityStatus"]): string {
  switch (status) {
    case "Approved":
      return "bg-[var(--color-ok-surface)] text-[var(--color-ok)]";
    case "Pending":
      return "bg-[var(--color-warn-surface)] text-[var(--color-warn)]";
    case "Rejected":
      return "bg-[var(--color-fail-surface)] text-[var(--color-fail)]";
    default:
      return "bg-[#F0F1F5] text-[#4B5165]";
  }
}

function evidencePillClass(status: CompetenceEvidenceDto["status"]): string {
  switch (status) {
    case "Approved":
      return "bg-[var(--color-ok-surface)] text-[var(--color-ok)]";
    case "Pending":
      return "bg-[var(--color-warn-surface)] text-[var(--color-warn)]";
    case "Rejected":
    case "Revoked":
      return "bg-[var(--color-fail-surface)] text-[var(--color-fail)]";
    case "Expired":
      return "bg-[#F0F1F5] text-[#4B5165]";
  }
}

export function VerificationWorkspace({
  initialState,
  initialNotifications,
}: VerificationWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [state, setState] = useState<OwnerVerificationState>(initialState);
  const [notifications, setNotifications] = useState<NotificationDto[]>(
    initialNotifications.notifications,
  );
  const [unreadCount, setUnreadCount] = useState<number>(
    initialNotifications.unreadCount,
  );

  // Identity form state
  const [identityRef, setIdentityRef] = useState("");
  const [syntheticDeclared, setSyntheticDeclared] = useState(false);
  const [submittingIdentity, setSubmittingIdentity] = useState(false);

  // Evidence form state
  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [credentialRef, setCredentialRef] = useState("");
  const [issuerScore, setIssuerScore] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  // Feedback state
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function refreshAll() {
    const [stateRes, notifRes] = await Promise.all([
      fetch("/api/verification/identity", { cache: "no-store" }),
      fetch("/api/notifications?limit=15", { cache: "no-store" }),
    ]);

    if (stateRes.ok) {
      const nextState = (await stateRes.json()) as OwnerVerificationState;
      setState(nextState);
    }
    if (notifRes.ok) {
      const nextNotifs = (await notifRes.json()) as ListNotificationsResult;
      setNotifications(nextNotifs.notifications);
      setUnreadCount(nextNotifs.unreadCount);
    }
  }

  async function handleIdentitySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSubmittingIdentity(true);

    try {
      const response = await fetch("/api/verification/identity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: identityRef,
          syntheticDeclared,
        }),
      });
      const payload = (await response.json()) as {
        request?: { reference: string };
      } & ApiErrorPayload;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ??
            "Unable to submit synthetic identity declaration.",
        );
        return;
      }

      setIdentityRef("");
      setSyntheticDeclared(false);
      setStatusMessage(
        `Synthetic identity reference ${payload.request?.reference ?? ""} submitted for Admin review.`,
      );
      await refreshAll();
    } catch {
      setErrorMessage("Network error while submitting identity declaration.");
    } finally {
      setSubmittingIdentity(false);
    }
  }

  async function handleEvidenceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!selectedFile) {
      setErrorMessage("Attach a PDF, PNG, or JPEG file (max 10 MB).");
      return;
    }

    setUploadingEvidence(true);
    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("issuer", issuer);
      formData.append("skills", skillsText);
      formData.append("issueDate", issueDate);
      if (expiryDate.trim()) formData.append("expiryDate", expiryDate.trim());
      if (credentialRef.trim()) {
        formData.append("reference", credentialRef.trim());
      }
      if (issuerScore.trim()) {
        formData.append("issuerScore", issuerScore.trim());
      }
      formData.append("file", selectedFile);

      const response = await fetch("/api/verification/evidence", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        evidence?: CompetenceEvidenceDto;
      } & ApiErrorPayload;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to upload competence evidence.",
        );
        return;
      }

      setTitle("");
      setIssuer("");
      setSkillsText("");
      setIssueDate("");
      setExpiryDate("");
      setCredentialRef("");
      setIssuerScore("");
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setStatusMessage(
        `Competence evidence "${payload.evidence?.title ?? ""}" verified and queued for Admin review.`,
      );
      await refreshAll();
    } catch {
      setErrorMessage("Network error while uploading competence evidence.");
    } finally {
      setUploadingEvidence(false);
    }
  }

  async function handleMarkAllRead() {
    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    if (response.ok) {
      await refreshAll();
    }
  }

  const approvedEvidenceCount = state.competenceEvidences.filter(
    (item) => item.status === "Approved",
  ).length;
  const pendingEvidenceCount = state.competenceEvidences.filter(
    (item) => item.status === "Pending",
  ).length;

  const spineSteps: GateSpineStep[] = state.hasFreelancerProfile
    ? [
        {
          id: "identity",
          label: "1. Synthetic identity (MOCK-*)",
          detail: `Status: ${state.identityStatus}`,
          done: state.identityStatus === "Approved",
        },
        {
          id: "evidence",
          label: "2. Competence evidence",
          detail:
            approvedEvidenceCount > 0
              ? `${approvedEvidenceCount} approved`
              : pendingEvidenceCount > 0
                ? `${pendingEvidenceCount} pending review`
                : "Optional PDF / PNG / JPEG",
          done: approvedEvidenceCount > 0,
        },
        {
          id: "bonus",
          label: "3. Verified profile bonus",
          detail: state.verifiedBonusGranted
            ? "+2 credits granted"
            : "Active Freelancer + Approved ID",
          done: state.verifiedBonusGranted,
        },
      ]
    : [
        {
          id: "identity",
          label: "1. Synthetic identity (MOCK-*)",
          detail: `Status: ${state.identityStatus}`,
          done: state.identityStatus === "Approved",
        },
        {
          id: "notifications",
          label: "2. Decision audit trail",
          detail: `${state.identityRequests.length} submission${state.identityRequests.length === 1 ? "" : "s"}`,
          done: state.identityRequests.length > 0,
        },
      ];

  const completedCount = spineSteps.filter((s) => s.done).length;
  const progressPercent = Math.round(
    (completedCount / spineSteps.length) * 100,
  );
  const firstOpenIndex = spineSteps.findIndex((s) => !s.done);
  const currentStepIndex =
    firstOpenIndex === -1 ? spineSteps.length - 1 : firstOpenIndex;

  const spineChip =
    state.identityStatus === "Approved"
      ? { label: "Identity approved", tone: "ok" as const }
      : state.identityStatus === "Pending"
        ? { label: "In review", tone: "warn" as const }
        : state.identityStatus === "Rejected"
          ? { label: "Action needed", tone: "fail" as const }
          : { label: "Optional", tone: "neutral" as const };

  return (
    <GateSpineShell
      activeNav="verify"
      spineEyebrow={`${state.activeRole ?? "Member"} · ${state.displayName}`}
      spineTitle={`Verification ${completedCount}/${spineSteps.length}`}
      spineChip={spineChip}
      steps={spineSteps}
      currentStepIndex={currentStepIndex}
      progressPercent={progressPercent}
      spineFooter={
        <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
          {state.hasFreelancerProfile ? (
            <div className="flex items-center justify-between rounded-lg bg-[var(--color-canvas)] px-3 py-2 text-xs">
              <span className="text-[var(--color-muted)]">Credits</span>
              <span className="font-medium text-[var(--color-rail)]">
                {state.creditBalance} / 20
              </span>
            </div>
          ) : null}
          <Link
            href="/dashboard"
            className="inline-flex w-full items-center justify-center rounded-lg border border-[#D7D9E3] bg-white px-3 py-2 text-xs font-medium text-[var(--color-rail)] hover:bg-[var(--color-canvas)]"
          >
            Back to dashboard
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
          <div>
            <p className="text-xs font-medium tracking-[0.12em] text-[var(--color-accent)] uppercase">
              Trust &amp; verification
            </p>
            <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
              Identity &amp; competence evidence
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {state.hasFreelancerProfile ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-xs font-medium text-[var(--color-rail)]">
                <Coins
                  className="h-3.5 w-3.5 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <span>{state.creditBalance} / 20 credits</span>
              </div>
            ) : null}
            <SignOutButton />
          </div>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border border-[#f0c6cc] bg-[var(--color-fail-surface)] px-4 py-3 text-sm text-[var(--color-fail)]"
          >
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border border-[#b9decb] bg-[var(--color-ok-surface)] px-4 py-3 text-sm text-[var(--color-ok)]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        {/* 1. Synthetic MOCK-* Identity Section */}
        <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <h2 className="text-base font-medium text-[var(--color-rail)]">
                Synthetic identity declaration
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${identityPillClass(state.identityStatus)}`}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-current"
              />
              {state.identityStatus}
            </span>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
            Kinetix uses synthetic <code className="font-medium text-[var(--color-rail)]">MOCK-*</code>{" "}
            references for academic identity simulation — never submit real CNIC,
            passport, or government identity numbers.
            {state.hasFreelancerProfile
              ? " Active Freelancers receive a one-time +2 credit bonus when approved."
              : ""}
          </p>

          {state.canSubmitIdentity ? (
            <form onSubmit={handleIdentitySubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="mock-identity-reference"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Synthetic reference
                </label>
                <input
                  id="mock-identity-reference"
                  type="text"
                  required
                  value={identityRef}
                  onChange={(e) => setIdentityRef(e.target.value)}
                  placeholder="MOCK-CNIC-2026-0042"
                  className="w-full max-w-md rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2.5 font-mono text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
                <p className="text-xs text-[var(--color-muted)]">
                  Must match <code>MOCK-</code> followed by 3–40 uppercase
                  letters, digits, or hyphens.
                </p>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-[var(--color-ink)]">
                <input
                  type="checkbox"
                  checked={syntheticDeclared}
                  onChange={(e) => setSyntheticDeclared(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-[#D7D9E3] accent-[var(--color-accent)]"
                />
                <span>
                  I confirm this reference is strictly synthetic and does not
                  represent real personal government identity data.
                </span>
              </label>

              <button
                type="submit"
                disabled={submittingIdentity || !syntheticDeclared || !identityRef.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingIdentity
                  ? "Submitting…"
                  : "Submit synthetic identity"}
              </button>
            </form>
          ) : (
            <div className="mt-4 rounded-lg bg-[var(--color-canvas)] px-4 py-3 text-sm text-[var(--color-muted)]">
              {state.identityStatus === "Approved"
                ? "Your synthetic identity declaration is approved."
                : "Your synthetic identity declaration is currently awaiting Admin review."}
            </div>
          )}

          {state.identityRequests.length > 0 ? (
            <div className="mt-5 border-t border-[var(--color-hairline)] pt-4">
              <p className="text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
                Identity submission history
              </p>
              <ul className="mt-2.5 divide-y divide-[var(--color-hairline)]">
                {state.identityRequests.map((req) => (
                  <li
                    key={req.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-2.5"
                  >
                    <div>
                      <p className="font-mono text-sm font-medium text-[var(--color-rail)]">
                        {req.reference}
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">
                        Submitted {formatTimestamp(req.createdAt)}
                        {req.decidedAt
                          ? ` · Decided ${formatTimestamp(req.decidedAt)}`
                          : ""}
                      </p>
                      {req.reason ? (
                        <p className="mt-1 text-xs text-[var(--color-ink)]">
                          Reason: {req.reason}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${identityPillClass(req.status)}`}
                    >
                      {req.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {/* 2. Freelancer Competence Evidence Upload & Full 5-Status History */}
        {state.hasFreelancerProfile ? (
          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileCheck2
                  className="h-4 w-4 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-medium text-[var(--color-rail)]">
                  Competence evidence upload
                </h2>
              </div>
              <span className="text-xs text-[var(--color-muted)]">
                PDF, PNG, or JPEG · max 10 MB · private storage
              </span>
            </div>

            <form onSubmit={handleEvidenceSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-title"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Credential title <span className="text-[var(--color-fail)]">*</span>
                  </label>
                  <input
                    id="evidence-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="AWS Certified Developer - Associate"
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-issuer"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Issuing organization{" "}
                    <span className="text-[var(--color-fail)]">*</span>
                  </label>
                  <input
                    id="evidence-issuer"
                    type="text"
                    required
                    value={issuer}
                    onChange={(e) => setIssuer(e.target.value)}
                    placeholder="Amazon Web Services"
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-issue-date"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Issue date <span className="text-[var(--color-fail)]">*</span>
                  </label>
                  <input
                    id="evidence-issue-date"
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-expiry-date"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Expiry date{" "}
                    <span className="text-xs font-normal text-[var(--color-muted)]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="evidence-expiry-date"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-skills"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Skills (comma-separated)
                  </label>
                  <input
                    id="evidence-skills"
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="AWS, Node.js, PostgreSQL"
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-reference"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Credential ID{" "}
                    <span className="text-xs font-normal text-[var(--color-muted)]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="evidence-reference"
                    type="text"
                    value={credentialRef}
                    onChange={(e) => setCredentialRef(e.target.value)}
                    placeholder="AWS-DVA-55821"
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-score"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Issuer score{" "}
                    <span className="text-xs font-normal text-[var(--color-muted)]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="evidence-score"
                    type="text"
                    value={issuerScore}
                    onChange={(e) => setIssuerScore(e.target.value)}
                    placeholder="910 / 1000"
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="evidence-file-input"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Evidence document{" "}
                  <span className="text-[var(--color-fail)]">*</span>
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    id="evidence-file-input"
                    type="file"
                    accept="application/pdf,image/png,image/jpeg"
                    onChange={(e) =>
                      setSelectedFile(e.target.files?.[0] ?? null)
                    }
                    className="text-sm text-[var(--color-ink)] file:mr-3 file:rounded-lg file:border file:border-[#D7D9E3] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--color-rail)] hover:file:bg-[var(--color-canvas)]"
                  />
                  {selectedFile ? (
                    <span className="text-xs text-[var(--color-muted)]">
                      {selectedFile.name} ({formatFileSize(selectedFile.size)})
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[var(--color-muted)]">
                  Magic bytes are verified server-side. Files are stored in a
                  private bucket and every view is audit logged.
                </p>
              </div>

              <button
                type="submit"
                disabled={uploadingEvidence || !selectedFile}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>
                  {uploadingEvidence
                    ? "Verifying & uploading…"
                    : "Upload competence evidence"}
                </span>
              </button>
            </form>

            {/* Full owner evidence history across all 5 statuses */}
            <div className="mt-6 border-t border-[var(--color-hairline)] pt-5">
              <h3 className="text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
                Your competence evidence history ({state.competenceEvidences.length})
              </h3>
              {state.competenceEvidences.length === 0 ? (
                <p className="mt-2.5 text-sm text-[var(--color-muted)]">
                  No competence evidence submitted yet. Each approved, unexpired
                  certificate contributes +5 competency points (up to 4
                  certificates = 20 points).
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--color-hairline)]">
                  {state.competenceEvidences.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-4 py-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText
                            className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                            aria-hidden="true"
                          />
                          <p className="text-sm font-medium text-[var(--color-rail)]">
                            {item.title}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${evidencePillClass(item.status)}`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--color-muted)]">
                          {item.issuer} · Issued {item.issueDate}
                          {item.expiryDate
                            ? ` · Expires ${item.expiryDate}`
                            : " · No expiry"}{" "}
                          · {item.fileName} ({formatFileSize(item.fileSize)})
                        </p>
                        {item.reason ? (
                          <p className="text-xs text-[var(--color-ink)]">
                            Decision note: {item.reason}
                          </p>
                        ) : null}
                      </div>

                      <a
                        href={item.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D7D9E3] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--color-rail)] hover:bg-[var(--color-canvas)]"
                      >
                        <span>View file</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : null}

        {/* 3. In-App Verification Notifications */}
        <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell
                className="h-4 w-4 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <h2 className="text-base font-medium text-[var(--color-rail)]">
                Verification notifications
              </h2>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-accent)]">
                  {unreadCount} unread
                </span>
              ) : null}
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="text-xs font-medium text-[var(--color-accent)] hover:underline"
              >
                Mark all read
              </button>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              No verification updates yet. Admin approval, rejection,
              revocation, and credential expiry notices appear here.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--color-hairline)]">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  className={`py-3 ${item.readAt ? "opacity-80" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[var(--color-rail)]">
                      {item.title}
                    </p>
                    <span className="text-xs text-[var(--color-muted)]">
                      {formatTimestamp(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </GateSpineShell>
  );
}
