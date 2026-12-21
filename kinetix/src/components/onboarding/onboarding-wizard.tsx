"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Coins,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { GateSpineShell } from "@/components/workspace/gate-spine-shell";
import type {
  CompleteOnboardingResult,
  OnboardingStateResult,
} from "@/server/onboarding-service";
import {
  AVAILABILITY_OPTIONS,
  type AvailabilityValue,
  CLIENT_CLASSIFICATIONS,
  type ClientClassification,
  FREELANCER_DESCRIPTION_MIN_LENGTH,
  FREELANCER_HEADLINE_MIN_LENGTH,
  MAX_CATEGORIES,
  MAX_SKILLS,
  ONBOARDING_CATEGORIES,
  SUGGESTED_SKILLS,
} from "@/server/rules/onboarding";

interface OnboardingWizardProps {
  initialState: OnboardingStateResult;
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    missingFields?: string[];
  };
}

const TIMEZONE_OPTIONS = [
  "Asia/Karachi",
  "Asia/Dubai",
  "UTC",
  "Europe/London",
  "America/New_York",
] as const;

const AVAILABILITY_DESCRIPTIONS: Record<AvailabilityValue, string> = {
  Available: "Open for new projects and eligible for matching.",
  Limited: "Selective capacity; remains eligible in matching.",
  Unavailable: "Paused; excluded from talent matching until switched back.",
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KX";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function fieldLabel(field: string): string {
  switch (field) {
    case "displayName":
      return "Full name (2+ characters)";
    case "classification":
      return "Account classification";
    case "organizationName":
      return "Organization name";
    case "contactName":
      return "Primary contact name";
    case "headline":
      return `Professional headline (${FREELANCER_HEADLINE_MIN_LENGTH}+ characters)`;
    case "description":
      return `Professional bio (${FREELANCER_DESCRIPTION_MIN_LENGTH}+ characters)`;
    case "skills":
      return "At least 1 skill";
    case "categories":
      return "At least 1 project category";
    case "minBudget":
      return "Minimum project budget (PKR > 0)";
    default:
      return field;
  }
}

export function OnboardingWizard({ initialState }: OnboardingWizardProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const [state, setState] = useState<OnboardingStateResult>(initialState);
  const role = state.role;

  const initialStep =
    role === "Client"
      ? (state.clientProfile?.onboardingStep ?? 1)
      : (state.freelancerProfile?.onboardingStep ?? 1);
  const [step, setStep] = useState<number>(Math.max(1, Math.min(4, initialStep)));

  // Shared account fields
  const [displayName, setDisplayName] = useState(state.account.displayName);
  const [timezone, setTimezone] = useState(
    state.account.timezone || "Asia/Karachi",
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    state.account.avatarUrl,
  );
  const [avatarVersion, setAvatarVersion] = useState(1);

  // Client fields
  const [classification, setClassification] = useState<ClientClassification>(
    state.clientProfile?.classification === "Organization"
      ? "Organization"
      : "Individual",
  );
  const [organizationName, setOrganizationName] = useState(
    state.clientProfile?.organizationName ?? "",
  );
  const [contactName, setContactName] = useState(
    state.clientProfile?.contactName ?? state.account.displayName,
  );
  const [contactPhone, setContactPhone] = useState(
    state.clientProfile?.contactPhone ?? "",
  );
  const [organizationBio, setOrganizationBio] = useState(
    state.clientProfile?.organizationBio ?? "",
  );

  // Freelancer fields
  const [headline, setHeadline] = useState(
    state.freelancerProfile?.headline ?? "",
  );
  const [description, setDescription] = useState(
    state.freelancerProfile?.description ?? "",
  );
  const [skills, setSkills] = useState<string[]>(
    state.freelancerProfile?.skills ?? [],
  );
  const [skillQuery, setSkillQuery] = useState("");
  const [categories, setCategories] = useState<string[]>(
    state.freelancerProfile?.categories ?? [],
  );
  const [minBudget, setMinBudget] = useState<string>(
    state.freelancerProfile?.minBudget !== null &&
      state.freelancerProfile?.minBudget !== undefined
      ? String(state.freelancerProfile.minBudget)
      : "",
  );
  const [availability, setAvailability] = useState<AvailabilityValue>(
    state.freelancerProfile?.availability ?? "Available",
  );
  const [portfolioUrl, setPortfolioUrl] = useState(
    state.freelancerProfile?.portfolioUrl ?? "",
  );

  // UI feedback
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [activating, setActivating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activationResult, setActivationResult] =
    useState<CompleteOnboardingResult | null>(null);

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    const pool = Array.from(new Set([...SUGGESTED_SKILLS, ...skills]));
    if (!q) return pool;
    return pool.filter((item) => item.toLowerCase().includes(q));
  }, [skillQuery, skills]);

  function transitionToStep(targetStep: number) {
    setStep(targetStep);
    requestAnimationFrame(() => {
      stepHeadingRef.current?.focus();
    });
  }

  function buildDraftPayload(targetStep: number) {
    if (role === "Client") {
      return {
        displayName,
        timezone,
        classification,
        organizationName:
          classification === "Organization" ? organizationName : null,
        contactName,
        contactPhone: contactPhone || null,
        organizationBio: organizationBio || null,
        onboardingStep: targetStep,
      };
    }

    const numericBudget =
      minBudget.trim().length > 0 && Number.isFinite(Number(minBudget))
        ? Number(minBudget)
        : null;

    return {
      displayName,
      timezone,
      headline,
      description,
      skills,
      categories,
      availability,
      minBudget: numericBudget,
      portfolioUrl: portfolioUrl.trim() || null,
      onboardingStep: targetStep,
    };
  }

  async function persistDraft(nextStep: number): Promise<boolean> {
    setErrorMessage(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const response = await fetch("/api/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          stepData: buildDraftPayload(nextStep),
        }),
      });
      const payload = (await response.json()) as OnboardingStateResult &
        ApiErrorPayload;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ??
            "Unable to save your progress. Please check your inputs.",
        );
        return false;
      }
      setState(payload);
      return true;
    } catch {
      setErrorMessage("Network error while saving onboarding progress.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleContinue() {
    const nextStep = Math.min(4, step + 1);
    const ok = await persistDraft(nextStep);
    if (ok) {
      transitionToStep(nextStep);
    }
  }

  async function handleSaveAndFinishLater() {
    const ok = await persistDraft(step);
    if (ok) {
      router.push("/dashboard");
      router.refresh();
    }
  }

  async function handleActivate() {
    setErrorMessage(null);
    setStatusMessage(null);
    setActivating(true);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          finalData: buildDraftPayload(4),
        }),
      });
      const payload = (await response.json()) as CompleteOnboardingResult &
        ApiErrorPayload;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ??
            "Complete all required profile fields before activating.",
        );
        return;
      }
      setActivationResult(payload);
      setState((prev) => ({
        ...prev,
        profileStatus: payload.profileStatus,
        creditBalance: payload.creditBalance,
        progress: payload.progress,
      }));
      setStatusMessage(
        role === "Freelancer" && payload.creditsGranted > 0
          ? `Profile activated and +${payload.creditsGranted} starting credits added to your ledger.`
          : `${role} profile is now Active.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Network error while activating your profile.");
    } finally {
      setActivating(false);
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setUploadingAvatar(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/avatars", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        avatarUrl?: string;
        mimeType?: string;
      } & ApiErrorPayload;

      if (!response.ok || !payload.avatarUrl) {
        setErrorMessage(
          payload.error?.message ??
            "Avatar upload failed. Use a valid PNG or JPEG under 5 MB.",
        );
        return;
      }

      setAvatarUrl(payload.avatarUrl);
      setAvatarVersion((v) => v + 1);
      setState((prev) => ({
        ...prev,
        account: { ...prev.account, avatarUrl: payload.avatarUrl ?? null },
      }));
      setStatusMessage("Profile photo uploaded and verified.");
    } catch {
      setErrorMessage("Network error while uploading avatar.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function toggleSkill(skill: string) {
    setSkills((prev) => {
      const exists = prev.some((s) => s.toLowerCase() === skill.toLowerCase());
      if (exists) {
        return prev.filter((s) => s.toLowerCase() !== skill.toLowerCase());
      }
      if (prev.length >= MAX_SKILLS) return prev;
      return [...prev, skill];
    });
  }

  function addCustomSkill() {
    const cleaned = skillQuery.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    if (!skills.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      if (skills.length < MAX_SKILLS) {
        setSkills((prev) => [...prev, cleaned]);
      }
    }
    setSkillQuery("");
  }

  function handleSkillKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      addCustomSkill();
    }
  }

  function toggleCategory(cat: string) {
    setCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.filter((item) => item !== cat);
      }
      if (prev.length >= MAX_CATEGORIES) return prev;
      return [...prev, cat];
    });
  }

  const progressPercent = Math.round(
    (state.progress.completedSteps / state.progress.totalSteps) * 100,
  );

  const spineChip =
    state.profileStatus === "Active"
      ? { label: "Active", tone: "ok" as const }
      : { label: `Step ${step} of 4`, tone: "accent" as const };

  const currentStepTitle = state.progress.steps[step - 1]?.label ?? "Setup";

  return (
    <GateSpineShell
      activeNav="onboarding"
      spineEyebrow={`${role} · ${displayName || state.account.displayName}`}
      spineTitle={`Setup ${state.progress.completedSteps}/${state.progress.totalSteps}`}
      spineChip={spineChip}
      steps={state.progress.steps.map((item) => ({
        id: item.id,
        label: `${item.stepNumber}. ${item.label}`,
        detail: item.detail,
        done: item.done,
      }))}
      currentStepIndex={step - 1}
      progressPercent={progressPercent}
      onStepClick={(index) => {
        setErrorMessage(null);
        transitionToStep(index + 1);
      }}
      spineFooter={
        <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
          <p className="text-xs leading-relaxed text-[var(--color-slate)]">
            {role === "Freelancer"
              ? "Save progress at any step. Activating your Freelancer profile grants +10 Earn-to-Bid credits once."
              : "Save progress at any step. PRD creation unlocks once profile setup and email confirmation are complete."}
          </p>
          {role === "Freelancer" ? (
            <div className="flex items-center justify-between rounded-lg bg-[var(--color-canvas)] px-3 py-2 text-xs">
              <span className="text-[var(--color-slate)]">Credit balance</span>
              <span className="font-medium text-[var(--color-ink)] tabular-nums">
                {state.creditBalance} / 20
              </span>
            </div>
          ) : null}
        </div>
      }
    >
      <div className="space-y-5">
        {!state.account.emailVerified ? (
          <VerifyEmailBanner email={state.account.email} />
        ) : null}

        {state.isSecondRoleOnboarding && state.account.activeRole ? (
          <div className="rounded-xl border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-ink)]">
            <span className="font-medium">Second-role activation:</span> your{" "}
            <span className="font-medium">{state.account.activeRole}</span> role
            stays active while you draft your {role} profile. Your active role
            switches to {role} only when you activate on Step 4.
          </div>
        ) : null}

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1
              ref={stepHeadingRef}
              tabIndex={-1}
              className="text-2xl font-medium tracking-[-0.02em] text-[var(--color-ink)]"
            >
              {currentStepTitle}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-slate)] tabular-nums">
              {role} setup · Step {step} of 4
            </p>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex min-h-[36px] items-center text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
          >
            View dashboard
          </Link>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-4 py-3 text-sm text-[var(--color-fail)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border border-[#B9DECB] bg-[var(--color-ok-surface)] px-4 py-3 text-sm text-[var(--color-ok)]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        {/* Activation summary plate */}
        {activationResult ? (
          <section className="rounded-xl border border-[#B9DECB] bg-[var(--color-surface)] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--color-ok-surface)] text-[var(--color-ok)]">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ok-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-ok)]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {role} profile active
                  </span>
                  <h2 className="mt-2 text-lg font-medium text-[var(--color-ink)] tabular-nums">
                    {role === "Freelancer"
                      ? activationResult.creditsGranted > 0
                        ? `Welcome aboard — +${activationResult.creditsGranted} credits granted`
                        : "Your Freelancer profile is active"
                      : "Your Client profile is active"}
                  </h2>
                  <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-[var(--color-slate)]">
                    {role === "Freelancer"
                      ? `Your Earn-to-Bid ledger now holds ${activationResult.creditBalance} of 20 maximum credits. ${
                          state.account.emailVerified
                            ? "You are eligible to appear in transparent 5-axis talent matching."
                            : "Confirm your email address from the banner above to become eligible for matching."
                        }`
                      : state.account.emailVerified
                        ? "Your Client profile and email are both verified. You are ready to draft structured PRDs."
                        : "Confirm your email address from the banner above to unlock PRD creation and publication."}
                  </p>
                </div>
              </div>

              {role === "Freelancer" ? (
                <div className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent-soft)] px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] tabular-nums">
                  <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{activationResult.creditBalance} / 20 credits</span>
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
              >
                Go to dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {role === "Freelancer" ? (
                <Link
                  href="/passport"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-accent)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
                >
                  View Reputation Passport
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Main step plate */}
        <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6">
          {/* CLIENT STEPS */}
          {role === "Client" && step === 1 ? (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="client-display-name"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Full name
                </label>
                <input
                  id="client-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Hira Saeed"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                />
              </div>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-medium text-[var(--color-ink)]">
                  Client account type
                </legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {CLIENT_CLASSIFICATIONS.map((option) => {
                    const selected = classification === option;
                    const Icon = option === "Organization" ? Building2 : User;
                    return (
                      <label
                        key={option}
                        className={`flex min-h-[44px] cursor-pointer items-start justify-between gap-3 rounded-lg border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
                          selected
                            ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
                            : "border-[var(--color-line-strong)] bg-white hover:bg-[var(--color-canvas)]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="classification"
                          value={option}
                          checked={selected}
                          onChange={() => setClassification(option)}
                          className="sr-only"
                        />
                        <span className="flex min-w-0 items-start gap-3">
                          <Icon
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-[var(--color-ink)]">
                              {option}
                            </span>
                            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--color-slate)]">
                              {option === "Organization"
                                ? "Hiring on behalf of a company, studio, or product team."
                                : "Independent founder or solo client commissioning projects."}
                            </span>
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white"
                              : "border-[var(--color-field-border)] bg-white"
                          }`}
                        >
                          {selected ? <Check className="h-2.5 w-2.5" /> : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {classification === "Organization" ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="client-org-name"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Organization name{" "}
                    <span
                      aria-hidden="true"
                      className="text-[var(--color-fail)]"
                    >
                      *
                    </span>
                    <span className="sr-only"> (required)</span>
                  </label>
                  <input
                    id="client-org-name"
                    name="organizationName"
                    type="text"
                    autoComplete="organization"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Indus Retail Labs"
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="client-timezone"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Timezone
                  </label>
                  <select
                    id="client-timezone"
                    name="timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] transition-colors focus:border-[var(--color-accent)]"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="client-bio"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Organization or project background{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)]">
                    (optional)
                  </span>
                </label>
                <textarea
                  id="client-bio"
                  name="organizationBio"
                  rows={3}
                  value={organizationBio}
                  onChange={(e) => setOrganizationBio(e.target.value)}
                  placeholder="Briefly describe your product domain or typical project scope."
                  className="w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                />
              </div>
            </div>
          ) : null}

          {role === "Client" && step === 2 ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="client-contact-name"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Primary contact name{" "}
                    <span
                      aria-hidden="true"
                      className="text-[var(--color-fail)]"
                    >
                      *
                    </span>
                    <span className="sr-only"> (required)</span>
                  </label>
                  <input
                    id="client-contact-name"
                    name="contactName"
                    type="text"
                    autoComplete="name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Hira Saeed"
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="client-contact-phone"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Contact phone{" "}
                    <span className="text-xs font-normal text-[var(--color-muted)]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="client-contact-phone"
                    name="contactPhone"
                    type="tel"
                    autoComplete="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+92-300-5550199"
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--color-hairline)] pt-5">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  Profile photo{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)]">
                    (optional · PNG or JPEG, up to 5 MB)
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {avatarUrl ? (
                    <Image
                      src={`${avatarUrl}?v=${avatarVersion}`}
                      alt={`${displayName} avatar`}
                      width={64}
                      height={64}
                      unoptimized
                      className="h-16 w-16 shrink-0 rounded-full border border-[var(--color-hairline)] object-cover"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-base font-medium text-[var(--color-accent-ink)]"
                    >
                      {initialsFromName(displayName)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={handleAvatarChange}
                      className="peer sr-only"
                      id="client-avatar-input"
                    />
                    <label
                      htmlFor="client-avatar-input"
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-accent)]"
                    >
                      <Upload
                        className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                        aria-hidden="true"
                      />
                      {uploadingAvatar
                        ? "Verifying & uploading…"
                        : "Upload PNG or JPEG"}
                    </label>
                    <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                      File format is verified by magic bytes before storage.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {role === "Client" && step === 3 ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4">
                <ShieldCheck
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    state.account.emailVerified
                      ? "text-[var(--color-ok)]"
                      : "text-[var(--color-warn)]"
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 text-sm leading-relaxed">
                  <p className="font-medium text-[var(--color-ink)]">
                    {state.account.emailVerified
                      ? "Email verified"
                      : "Email verification pending"}{" "}
                    <span className="break-words font-normal text-[var(--color-slate)]">
                      ({state.account.email})
                    </span>
                  </p>
                  <p className="mt-1 text-[var(--color-slate)]">
                    {state.account.emailVerified
                      ? "Your email address is confirmed. Activating your Client profile in the next step unlocks PRD creation and publication."
                      : "You can finish onboarding now, then click the 24-hour confirmation link in your inbox before creating or publishing a PRD."}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-[#D9D4FA] bg-[var(--color-accent-soft)] p-4 text-sm text-[var(--color-ink)]">
                <p className="font-medium">Optional synthetic identity check</p>
                <p className="mt-1 leading-relaxed text-[var(--color-slate)]">
                  Synthetic identity references (
                  <code className="font-medium text-[var(--color-ink)]">
                    MOCK-*
                  </code>
                  ) are optional during setup and can be skipped now or
                  submitted anytime from the verification hub.
                </p>
                <div className="mt-3">
                  <Link
                    href="/verification"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
                  >
                    Open identity verification
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          {role === "Client" && step === 4 ? (
            <div className="space-y-5">
              <dl className="divide-y divide-[var(--color-hairline)] text-sm">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Account name
                  </dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                    {displayName || "—"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Classification
                  </dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                    {classification}
                    {classification === "Organization" && organizationName
                      ? ` · ${organizationName}`
                      : ""}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Primary contact
                  </dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                    {contactName || "Missing"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Email confirmation
                  </dt>
                  <dd className="sm:text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        state.account.emailVerified
                          ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                          : "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-current"
                      />
                      {state.account.emailVerified ? "Confirmed" : "Pending"}
                    </span>
                  </dd>
                </div>
              </dl>

              {state.progress.missingFields.length > 0 ? (
                <div className="rounded-lg border border-[#F0D9A6] bg-[var(--color-warn-surface)] p-4 text-sm text-[var(--color-warn)]">
                  <p className="font-medium">
                    Complete these required fields before activation:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[var(--color-ink)]">
                    {state.progress.missingFields.map((field) => (
                      <li key={field}>{fieldLabel(field)}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* FREELANCER STEPS */}
          {role === "Freelancer" && step === 1 ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="freelancer-display-name"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Full name
                  </label>
                  <input
                    id="freelancer-display-name"
                    name="displayName"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Bilal Ahmed"
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="freelancer-timezone"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Timezone
                  </label>
                  <select
                    id="freelancer-timezone"
                    name="timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] transition-colors focus:border-[var(--color-accent)]"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="freelancer-headline"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Professional headline{" "}
                    <span
                      aria-hidden="true"
                      className="text-[var(--color-fail)]"
                    >
                      *
                    </span>
                    <span className="sr-only"> (required)</span>
                  </label>
                  <span
                    id="freelancer-headline-count"
                    aria-live="off"
                    className={`text-xs font-medium tabular-nums ${
                      headline.trim().length >= FREELANCER_HEADLINE_MIN_LENGTH
                        ? "text-[var(--color-ok)]"
                        : "text-[var(--color-muted)]"
                    }`}
                  >
                    {headline.trim().length} / {FREELANCER_HEADLINE_MIN_LENGTH}+
                    chars
                    {headline.trim().length >= FREELANCER_HEADLINE_MIN_LENGTH
                      ? " · Ready"
                      : ""}
                  </span>
                </div>
                <input
                  id="freelancer-headline"
                  name="headline"
                  type="text"
                  maxLength={140}
                  aria-describedby="freelancer-headline-count"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Full-Stack Next.js & PostgreSQL Engineer"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="freelancer-description"
                    className="block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Bio &amp; delivery focus{" "}
                    <span
                      aria-hidden="true"
                      className="text-[var(--color-fail)]"
                    >
                      *
                    </span>
                    <span className="sr-only"> (required)</span>
                  </label>
                  <span
                    id="freelancer-description-count"
                    aria-live="off"
                    className={`text-xs font-medium tabular-nums ${
                      description.trim().length >=
                      FREELANCER_DESCRIPTION_MIN_LENGTH
                        ? "text-[var(--color-ok)]"
                        : "text-[var(--color-muted)]"
                    }`}
                  >
                    {description.trim().length} /{" "}
                    {FREELANCER_DESCRIPTION_MIN_LENGTH}+ chars
                    {description.trim().length >=
                    FREELANCER_DESCRIPTION_MIN_LENGTH
                      ? " · Ready"
                      : ""}
                  </span>
                </div>
                <textarea
                  id="freelancer-description"
                  name="description"
                  rows={4}
                  maxLength={2000}
                  aria-describedby="freelancer-description-count"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the systems you build, key engineering domains, and how you deliver milestone-based work."
                  className="w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                />
              </div>
            </div>
          ) : null}

          {role === "Freelancer" && step === 2 ? (
            <div className="space-y-6">
              {/* Interactive searchable skill chips */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="skill-search-input"
                    className="text-sm font-medium text-[var(--color-ink)]"
                  >
                    Skills{" "}
                    <span
                      aria-hidden="true"
                      className="text-[var(--color-fail)]"
                    >
                      *
                    </span>
                    <span className="sr-only"> (required)</span>{" "}
                    <span className="text-xs font-normal text-[var(--color-muted)] tabular-nums">
                      ({skills.length} selected · max {MAX_SKILLS})
                    </span>
                  </label>
                </div>

                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="skill-search-input"
                      name="skillSearch"
                      type="search"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={skillQuery}
                      onChange={(e) => setSkillQuery(e.target.value)}
                      onKeyDown={handleSkillKeyDown}
                      placeholder="Filter skills or add a custom skill"
                      className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addCustomSkill}
                    disabled={!skillQuery.trim() || skills.length >= MAX_SKILLS}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add
                  </button>
                </div>

                {skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <button
                        key={`selected-${skill}`}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        aria-label={`Remove skill ${skill}`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[#E4E0FC]"
                      >
                        <span>{skill}</span>
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {filteredSkills.map((skill) => {
                    const isSelected = skills.some(
                      (s) => s.toLowerCase() === skill.toLowerCase(),
                    );
                    if (isSelected) return null;
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        aria-label={`Add skill ${skill}`}
                        className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--color-line-strong)] bg-white px-3 py-1 text-xs text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]/50"
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selectable category tiles */}
              <div className="space-y-2.5 border-t border-[var(--color-hairline)] pt-5">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  Project categories{" "}
                  <span aria-hidden="true" className="text-[var(--color-fail)]">
                    *
                  </span>
                  <span className="sr-only"> (required)</span>{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)] tabular-nums">
                    ({categories.length} selected · max {MAX_CATEGORIES})
                  </span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {ONBOARDING_CATEGORIES.map((category) => {
                    const selected = categories.includes(category.id);
                    return (
                      <button
                        key={category.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleCategory(category.id)}
                        className={`flex min-h-[64px] flex-col justify-between rounded-lg border p-3 text-left transition-colors ${
                          selected
                            ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
                            : "border-[var(--color-line-strong)] bg-white hover:bg-[var(--color-canvas)]"
                        }`}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium text-[var(--color-ink)]">
                            {category.label}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white"
                                : "border-[var(--color-field-border)] bg-white"
                            }`}
                          >
                            {selected ? (
                              <Check className="h-2.5 w-2.5" />
                            ) : null}
                          </span>
                        </span>
                        <span className="mt-1 block text-xs text-[var(--color-muted)] tabular-nums">
                          {category.medianHint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Minimum PKR budget */}
              <div className="space-y-1.5 border-t border-[var(--color-hairline)] pt-5">
                <label
                  htmlFor="freelancer-min-budget"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Minimum project budget (PKR){" "}
                  <span aria-hidden="true" className="text-[var(--color-fail)]">
                    *
                  </span>
                  <span className="sr-only"> (required)</span>
                </label>
                <div className="relative max-w-xs">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-xs font-medium text-[var(--color-muted)]"
                  >
                    PKR
                  </span>
                  <input
                    id="freelancer-min-budget"
                    name="minBudget"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1000}
                    aria-describedby="freelancer-min-budget-hint"
                    value={minBudget}
                    onChange={(e) => setMinBudget(e.target.value)}
                    placeholder="150000"
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white py-2.5 pr-3.5 pl-12 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] tabular-nums transition-colors focus:border-[var(--color-accent)]"
                  />
                </div>
                <p
                  id="freelancer-min-budget-hint"
                  className="text-xs text-[var(--color-muted)]"
                >
                  Matching filters out projects below your minimum PKR budget.
                </p>
              </div>
            </div>
          ) : null}

          {role === "Freelancer" && step === 3 ? (
            <div className="space-y-6">
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-medium text-[var(--color-ink)]">
                  Matching availability
                </legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {AVAILABILITY_OPTIONS.map((option) => {
                    const selected = availability === option;
                    return (
                      <label
                        key={option}
                        className={`flex min-h-[44px] cursor-pointer flex-col gap-1.5 rounded-lg border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
                          selected
                            ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
                            : "border-[var(--color-line-strong)] bg-white hover:bg-[var(--color-canvas)]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="availability"
                          value={option}
                          checked={selected}
                          onChange={() => setAvailability(option)}
                          className="sr-only"
                        />
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[var(--color-ink)]">
                            {option}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white"
                                : "border-[var(--color-field-border)] bg-white"
                            }`}
                          >
                            {selected ? (
                              <Check className="h-2.5 w-2.5" />
                            ) : null}
                          </span>
                        </span>
                        <span className="text-xs leading-relaxed text-[var(--color-slate)]">
                          {AVAILABILITY_DESCRIPTIONS[option]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-2 border-t border-[var(--color-hairline)] pt-5">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  Profile photo{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)]">
                    (optional · PNG or JPEG, up to 5 MB)
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {avatarUrl ? (
                    <Image
                      src={`${avatarUrl}?v=${avatarVersion}`}
                      alt={`${displayName} avatar`}
                      width={64}
                      height={64}
                      unoptimized
                      className="h-16 w-16 shrink-0 rounded-full border border-[var(--color-hairline)] object-cover"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-base font-medium text-[var(--color-accent-ink)]"
                    >
                      {initialsFromName(displayName)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={handleAvatarChange}
                      className="peer sr-only"
                      id="freelancer-avatar-input"
                    />
                    <label
                      htmlFor="freelancer-avatar-input"
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-accent)]"
                    >
                      <Upload
                        className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                        aria-hidden="true"
                      />
                      {uploadingAvatar
                        ? "Verifying & uploading…"
                        : "Upload PNG or JPEG"}
                    </label>
                    <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                      Magic bytes are verified server-side before saving to
                      object storage.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[var(--color-hairline)] pt-5">
                <label
                  htmlFor="freelancer-portfolio-url"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Portfolio URL{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)]">
                    (optional)
                  </span>
                </label>
                <input
                  id="freelancer-portfolio-url"
                  name="portfolioUrl"
                  type="url"
                  autoComplete="url"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://portfolio.example.pk"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
                />
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-[#D9D4FA] bg-[var(--color-accent-soft)] p-4 text-sm text-[var(--color-ink)]">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-ink)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="leading-relaxed text-[var(--color-slate)]">
                    Synthetic identity (
                    <code className="font-medium text-[var(--color-ink)]">
                      MOCK-*
                    </code>
                    ) and competence certificates (PDF/PNG/JPEG, up to 10 MB)
                    are optional here and can be skipped or submitted from your
                    verification hub. Activating grants{" "}
                    <strong className="text-[var(--color-ink)]">
                      +10 Earn-to-Bid credits
                    </strong>{" "}
                    (plus{" "}
                    <strong className="text-[var(--color-ink)]">
                      +2 credits
                    </strong>{" "}
                    once your identity is approved).
                  </p>
                  <div className="mt-3">
                    <Link
                      href="/verification"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
                    >
                      Submit identity or evidence
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {role === "Freelancer" && step === 4 ? (
            <div className="space-y-5">
              <dl className="divide-y divide-[var(--color-hairline)] text-sm">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Headline
                  </dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                    {headline.trim() || "Missing"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">Skills</dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                    {skills.length > 0 ? skills.join(", ") : "None selected"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Categories
                  </dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                    {categories.length > 0
                      ? categories.join(", ")
                      : "None selected"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Minimum budget
                  </dt>
                  <dd className="font-medium text-[var(--color-ink)] tabular-nums sm:text-right">
                    {minBudget.trim() && Number(minBudget) > 0
                      ? `PKR ${Number(minBudget).toLocaleString("en-PK")}`
                      : "Missing"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Availability
                  </dt>
                  <dd className="font-medium text-[var(--color-ink)] sm:text-right">
                    {availability}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-[var(--color-muted)]">
                    Activation grant
                  </dt>
                  <dd className="font-medium text-[var(--color-accent-ink)] tabular-nums sm:text-right">
                    {state.profileStatus === "Active"
                      ? `Granted (${state.creditBalance} / 20 credits)`
                      : "+10 Earn-to-Bid credits (one-time)"}
                  </dd>
                </div>
              </dl>

              {state.progress.missingFields.length > 0 ? (
                <div className="rounded-lg border border-[#F0D9A6] bg-[var(--color-warn-surface)] p-4 text-sm text-[var(--color-warn)]">
                  <p className="font-medium">
                    Complete these required fields before activation:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[var(--color-ink)]">
                    {state.progress.missingFields.map((field) => (
                      <li key={field}>{fieldLabel(field)}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Wizard footer controls */}
          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-[var(--color-hairline)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleSaveAndFinishLater}
              disabled={saving || activating}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save & finish later"}
            </button>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    transitionToStep(Math.max(1, step - 1));
                  }}
                  disabled={saving || activating}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-white px-4 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </button>
              ) : null}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleContinue}
                  disabled={saving}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial"
                >
                  {saving ? "Saving…" : "Continue"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleActivate}
                  disabled={activating}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial"
                >
                  {activating
                    ? "Activating…"
                    : state.profileStatus === "Active"
                      ? `Save ${role} profile`
                      : role === "Freelancer"
                        ? "Activate & claim +10 credits"
                        : "Activate Client profile"}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </GateSpineShell>
  );
}
