"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useAiJobStream } from "@/components/ai/use-ai-job-stream";
import {
  CHAT_MESSAGE_MAX_LENGTH,
  CHAT_MESSAGE_MIN_LENGTH,
  extractStreamingReply,
} from "@/server/rules/scopescribe-chat";
import type {
  AdoptSuggestionResult,
  DismissSuggestionResult,
  RetryScopeScribeTurnResult,
  ScopeScribeConversationDto,
  ScopeScribeSuggestionDto,
  ScopeScribeTurnDto,
  SendScopeScribeMessageResult,
} from "@/server/scopescribe-chat-service";
import { FIELD_CLASS } from "./field-styles";
import { useScopeScribeStudio } from "./scopescribe-studio";

interface ScopeScribeRailProps {
  projectId: string;
  initialConversation: ScopeScribeConversationDto;
  canEdit: boolean;
}

const STEP_LABELS: Record<string, string> = {
  "validating-input": "Reading your brief and adopted draft…",
  "calling-model": "Streaming reply and provisional suggestions…",
  "validating-output": "Validating structured suggestions…",
};

function formatStreamStatus(
  status: string | null,
  steps: readonly string[],
  phase: string,
): string {
  if (phase === "session_ended") return "Session ended — sign in again to continue.";
  if (status === "Retrying") return "Retrying after a transient AI error…";
  const lastStep = steps.at(-1);
  if (lastStep && STEP_LABELS[lastStep]) return STEP_LABELS[lastStep]!;
  if (status === "Running") return "Drafting reply…";
  if (status === "Queued") return "Queued for ScopeScribe…";
  return "Connecting to ScopeScribe…";
}

function SuggestionCard({
  suggestion,
  canEdit,
  busy,
  error,
  onAdopt,
  onDismiss,
}: {
  suggestion: ScopeScribeSuggestionDto;
  canEdit: boolean;
  busy: boolean;
  error: string | null;
  onAdopt: (suggestion: ScopeScribeSuggestionDto) => void;
  onDismiss: (suggestion: ScopeScribeSuggestionDto) => void;
}) {
  const pending = suggestion.status === "Pending";
  const adopted = suggestion.status === "Adopted";

  return (
    <div
      className={
        pending
          ? "rounded-lg border border-dashed border-[#B8AEF7] bg-[#FAF9FF] p-3"
          : "rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] p-3"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[11px] font-medium tracking-[0.02em] text-[var(--color-muted)] uppercase">
          {pending
            ? "Provisional · Not counted"
            : adopted
              ? `Adopted${suggestion.adoptedRevision !== null ? ` · rev ${suggestion.adoptedRevision}` : ""}`
              : "Dismissed"}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            pending
              ? "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
              : adopted
                ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                : "bg-[var(--color-track)] text-[var(--color-muted)]"
          }`}
        >
          {adopted ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
          {suggestion.status}
        </span>
      </div>

      <p className="mt-1.5 text-[11.5px] font-medium text-[var(--color-accent-ink)]">
        Target section: {suggestion.sectionLabel}
      </p>

      <p className="mt-1 text-[13px] leading-relaxed whitespace-pre-wrap text-[var(--color-ink)]">
        {suggestion.text}
      </p>

      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
        {suggestion.rationale}
      </p>

      {error ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-fail)]">
          {error}
        </p>
      ) : null}

      {pending ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canEdit || busy}
            onClick={() => onAdopt(suggestion)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? "Adopting…" : "Adopt into Draft"}
          </button>
          <button
            type="button"
            disabled={!canEdit || busy}
            onClick={() => onDismiss(suggestion)}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-transparent px-2.5 text-xs font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-track)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function ScopeScribeRail({
  projectId,
  initialConversation,
  canEdit,
}: ScopeScribeRailProps) {
  const studioBridge = useScopeScribeStudio();
  const [turns, setTurns] = useState<ScopeScribeTurnDto[]>(initialConversation.turns);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [retryingTurnId, setRetryingTurnId] = useState<string | null>(null);
  const [busySuggestionId, setBusySuggestionId] = useState<string | null>(null);
  const [suggestionErrors, setSuggestionErrors] = useState<Record<string, string>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const settledJobRef = useRef<string | null>(null);

  const activePendingTurn = useMemo(
    () => turns.find((turn) => turn.status === "Pending") ?? null,
    [turns],
  );
  const activeJobId = activePendingTurn?.aiJobId ?? null;
  const stream = useAiJobStream(activeJobId);

  const streamingReply = useMemo(
    () => (activeJobId ? extractStreamingReply(stream.text) : ""),
    [activeJobId, stream.text],
  );

  const pendingSuggestionCount = useMemo(
    () =>
      turns.reduce(
        (sum, turn) =>
          sum + turn.suggestions.filter((suggestion) => suggestion.status === "Pending").length,
        0,
      ),
    [turns],
  );

  const refreshConversation = useCallback(async () => {
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/chat`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as ScopeScribeConversationDto;
      setTurns(data.turns);
    } catch {
      // Ignore transient refresh failures; user can retry or reload.
    }
  }, [projectId]);

  useEffect(() => {
    if (!activeJobId) return;
    if (
      stream.phase !== "completed" &&
      stream.phase !== "failed" &&
      stream.phase !== "budget_exhausted"
    ) {
      return;
    }
    if (settledJobRef.current === activeJobId) return;
    settledJobRef.current = activeJobId;
    void refreshConversation();
  }, [activeJobId, refreshConversation, stream.phase]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [turns.length, streamingReply]);

  const submitMessage = async () => {
    const trimmed = message.trim();
    if (!canEdit || sending || activePendingTurn || trimmed.length < CHAT_MESSAGE_MIN_LENGTH) {
      return;
    }
    setComposerError(null);
    setSending(true);
    try {
      if (studioBridge?.dirty) {
        const rev = await studioBridge.ensureDraftSaved();
        if (rev === null) {
          setComposerError(
            "Save or resolve your draft changes on the canvas before messaging ScopeScribe.",
          );
          return;
        }
      }
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setComposerError(body?.error?.message ?? "Could not send message. Try again.");
        return;
      }
      const result = body as SendScopeScribeMessageResult;
      settledJobRef.current = null;
      setMessage("");
      setTurns((prev) => {
        const exists = prev.some((turn) => turn.id === result.turn.id);
        return exists
          ? prev.map((turn) => (turn.id === result.turn.id ? result.turn : turn))
          : [...prev, result.turn];
      });
    } catch {
      setComposerError("Could not reach ScopeScribe. Check your connection.");
    } finally {
      setSending(false);
    }
  };

  const onFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitMessage();
  };

  const onComposerKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitMessage();
    }
  };

  const handleRetry = async (turnId: string) => {
    if (!canEdit || retryingTurnId || activePendingTurn) return;
    setComposerError(null);
    setRetryingTurnId(turnId);
    try {
      if (studioBridge?.dirty) {
        const rev = await studioBridge.ensureDraftSaved();
        if (rev === null) {
          setComposerError("Save or resolve your draft changes before retrying.");
          return;
        }
      }
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/chat/turns/${encodeURIComponent(turnId)}/retry`,
        { method: "POST" },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setComposerError(body?.error?.message ?? "Could not retry this turn.");
        return;
      }
      const result = body as RetryScopeScribeTurnResult;
      settledJobRef.current = null;
      setTurns((prev) =>
        prev.map((turn) => (turn.id === result.turn.id ? result.turn : turn)),
      );
    } catch {
      setComposerError("Could not reach ScopeScribe to retry. Check your connection.");
    } finally {
      setRetryingTurnId(null);
    }
  };

  const replaceSuggestion = (updated: ScopeScribeSuggestionDto) => {
    setTurns((prev) =>
      prev.map((turn) =>
        turn.id === updated.turnId
          ? {
              ...turn,
              suggestions: turn.suggestions.map((item) =>
                item.id === updated.id ? updated : item,
              ),
            }
          : turn,
      ),
    );
  };

  const handleAdopt = async (suggestion: ScopeScribeSuggestionDto) => {
    if (!canEdit || busySuggestionId) return;
    setBusySuggestionId(suggestion.id);
    setSuggestionErrors((prev) => {
      const next = { ...prev };
      delete next[suggestion.id];
      return next;
    });
    try {
      let expectedRevision: number | undefined = studioBridge?.draftRevision;
      if (studioBridge?.dirty) {
        const savedRevision = await studioBridge.ensureDraftSaved();
        if (savedRevision === null) {
          setSuggestionErrors((prev) => ({
            ...prev,
            [suggestion.id]:
              "Fix or save your pending canvas changes before adopting this suggestion.",
          }));
          return;
        }
        expectedRevision = savedRevision;
      }

      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/chat/suggestions/${encodeURIComponent(suggestion.id)}/adopt`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            expectedRevision !== undefined ? { expectedRevision } : {},
          ),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setSuggestionErrors((prev) => ({
          ...prev,
          [suggestion.id]:
            body?.error?.message ?? "Could not adopt this suggestion into the draft.",
        }));
        return;
      }
      const result = body as AdoptSuggestionResult;
      replaceSuggestion(result.suggestion);
      studioBridge?.applyAdoptedStudio(result.studio, result.suggestion.section);
    } catch {
      setSuggestionErrors((prev) => ({
        ...prev,
        [suggestion.id]: "Could not reach the server. Try adopting again.",
      }));
    } finally {
      setBusySuggestionId(null);
    }
  };

  const handleDismiss = async (suggestion: ScopeScribeSuggestionDto) => {
    if (!canEdit || busySuggestionId) return;
    setBusySuggestionId(suggestion.id);
    setSuggestionErrors((prev) => {
      const next = { ...prev };
      delete next[suggestion.id];
      return next;
    });
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/chat/suggestions/${encodeURIComponent(suggestion.id)}/dismiss`,
        { method: "POST" },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setSuggestionErrors((prev) => ({
          ...prev,
          [suggestion.id]: body?.error?.message ?? "Could not dismiss this suggestion.",
        }));
        return;
      }
      const result = body as DismissSuggestionResult;
      replaceSuggestion(result.suggestion);
    } catch {
      setSuggestionErrors((prev) => ({
        ...prev,
        [suggestion.id]: "Could not reach the server. Try again.",
      }));
    } finally {
      setBusySuggestionId(null);
    }
  };

  const canSend =
    canEdit &&
    !sending &&
    !activePendingTurn &&
    message.trim().length >= CHAT_MESSAGE_MIN_LENGTH;

  return (
    <section
      aria-labelledby="scopescribe-rail-title"
      className="flex flex-col rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)]"
    >
      <header className="border-b border-[var(--color-hairline)] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-4 w-4 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <h2
              id="scopescribe-rail-title"
              className="text-[14px] font-medium text-[var(--color-rail)]"
            >
              ScopeScribe AG-01
            </h2>
          </div>
          {pendingSuggestionCount > 0 ? (
            <span className="inline-flex items-center rounded-full bg-[var(--color-warn-surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--color-warn)]">
              {pendingSuggestionCount} provisional
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
          Paste a rough brief or answer questions. Suggestions stay provisional and never count
          toward the PRD until you adopt them into the draft.
        </p>
      </header>

      <div
        ref={scrollRef}
        aria-live="polite"
        className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {turns.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--color-line-strong)] bg-[var(--color-canvas)] p-3.5 text-xs leading-relaxed text-[var(--color-slate)]">
            <p className="font-medium text-[var(--color-ink)]">Start with what you know</p>
            <p className="mt-1">
              Describe your project in plain language. ScopeScribe will ask clarifying questions
              and propose provisional cards you can adopt into specific PRD sections with one click.
            </p>
          </div>
        ) : (
          <ol className="space-y-4">
            {turns.map((turn, index) => {
              const isStreaming = turn.status === "Pending";
              const isFailed = turn.status === "Failed";
              return (
                <li key={turn.id} className="space-y-2.5">
                  <div className="ml-8 rounded-[10px] bg-[var(--color-accent)] px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap text-white">
                    {turn.message}
                  </div>

                  {isStreaming ? (
                    <div className="space-y-2">
                      {streamingReply ? (
                        <div className="mr-4 rounded-[10px] bg-[#F1F2F6] px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap text-[var(--color-ink)]">
                          <span className="block text-[11px] font-medium tracking-[0.02em] text-[var(--color-muted)]">
                            AG-01
                          </span>
                          <p className="mt-1">{streamingReply}</p>
                        </div>
                      ) : null}
                      <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                        <Clock
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)] motion-safe:animate-pulse"
                          aria-hidden="true"
                        />
                        <span>
                          Turn {index + 1} ·{" "}
                          {formatStreamStatus(stream.status, stream.steps, stream.phase)}
                          {turn.aiJobId ? ` · #${turn.aiJobId.slice(0, 6)}` : ""}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {turn.status === "Answered" ? (
                    <div className="space-y-2.5">
                      <div className="mr-4 rounded-[10px] bg-[#F1F2F6] px-3 py-2.5 text-[13px] leading-relaxed text-[var(--color-ink)]">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium tracking-[0.02em] text-[var(--color-muted)]">
                          <span>
                            AG-01
                            {turn.configVersion ? ` · v${turn.configVersion.version}` : ""}
                          </span>
                          {turn.needsHumanReview ? (
                            <span className="text-[var(--color-warn)]">Low confidence — review</span>
                          ) : null}
                        </div>
                        {turn.reply ? (
                          <p className="mt-1 whitespace-pre-wrap">{turn.reply}</p>
                        ) : null}

                        {turn.questions.length > 0 ? (
                          <div className="mt-2.5 border-t border-[var(--color-hairline)] pt-2">
                            <p className="text-[11.5px] font-medium text-[var(--color-slate)]">
                              Clarifying questions
                            </p>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-[12.5px] text-[var(--color-slate)]">
                              {turn.questions.map((question, qIndex) => (
                                <li key={`${turn.id}-q-${qIndex}`}>{question}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>

                      {turn.suggestions.length > 0 ? (
                        <div className="space-y-2">
                          {turn.suggestions.map((suggestion) => (
                            <SuggestionCard
                              key={suggestion.id}
                              suggestion={suggestion}
                              canEdit={canEdit}
                              busy={busySuggestionId === suggestion.id}
                              error={suggestionErrors[suggestion.id] ?? null}
                              onAdopt={(item) => void handleAdopt(item)}
                              onDismiss={(item) => void handleDismiss(item)}
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {isFailed ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-[var(--color-fail)]/30 bg-[var(--color-fail-surface)] p-3 text-xs text-[var(--color-ink)]"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-fail)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="font-medium text-[var(--color-fail)]">
                              ScopeScribe could not complete this turn
                            </span>
                            {turn.errorCode ? (
                              <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--color-fail)]">
                                {turn.errorCode}
                              </span>
                            ) : null}
                          </div>
                          <p className="leading-relaxed text-[var(--color-slate)]">
                            {turn.errorMessage ?? "The AI service did not respond."} Your message is
                            saved in the conversation.
                          </p>
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={!canEdit || retryingTurnId !== null || Boolean(activePendingTurn)}
                              onClick={() => void handleRetry(turn.id)}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-fail)]/40 bg-white px-3 text-xs font-medium text-[var(--color-fail)] transition-colors hover:bg-[var(--color-fail-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              {retryingTurnId === turn.id ? "Retrying…" : "Retry"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <form
        onSubmit={onFormSubmit}
        className="border-t border-[var(--color-hairline)] p-3.5"
      >
        {composerError ? (
          <p role="alert" className="mb-2 text-xs text-[var(--color-fail)]">
            {composerError}
          </p>
        ) : null}
        <label htmlFor="scopescribe-chat-input" className="sr-only">
          Brief or reply to ScopeScribe
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="scopescribe-chat-input"
            rows={2}
            maxLength={CHAT_MESSAGE_MAX_LENGTH}
            disabled={!canEdit || sending || Boolean(activePendingTurn)}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={onComposerKeyDown}
            placeholder={
              canEdit
                ? "Paste a rough brief or answer ScopeScribe…"
                : "Verify your email and complete setup to use ScopeScribe."
            }
            className={`${FIELD_CLASS} min-h-[44px] flex-1 resize-none text-[13px] leading-relaxed`}
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message to ScopeScribe"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent)] text-white transition-colors hover:bg-[var(--color-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--color-muted)]">
          Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </section>
  );
}
