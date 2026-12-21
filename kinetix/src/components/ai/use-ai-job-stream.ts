"use client";

import { useEffect, useState } from "react";

export type AiJobStreamPhase =
  | "connecting"
  | "live"
  | "completed"
  | "failed"
  | "budget_exhausted"
  | "session_ended";

export interface AiJobStreamState {
  phase: AiJobStreamPhase;
  status: string | null;
  steps: string[];
  text: string;
  error: { code: string; message: string } | null;
}

const INITIAL: AiJobStreamState = {
  phase: "connecting",
  status: null,
  steps: [],
  text: "",
  error: null,
};

interface KeyedStreamState {
  jobId: string | null;
  state: AiJobStreamState;
}

/** Follows `/api/ai/jobs/[id]/stream` live: status, step events and streamed token chunks. */
export function useAiJobStream(jobId: string | null): AiJobStreamState {
  const [keyed, setKeyed] = useState<KeyedStreamState>({ jobId: null, state: INITIAL });

  useEffect(() => {
    if (!jobId) return;
    let closed = false;
    const source = new EventSource(`/api/ai/jobs/${encodeURIComponent(jobId)}/stream`);
    const parse = (event: MessageEvent<string>) =>
      JSON.parse(event.data) as Record<string, unknown>;

    const update = (fn: (prev: AiJobStreamState) => AiJobStreamState) => {
      if (closed) return;
      setKeyed((current) => ({
        jobId,
        state: fn(current.jobId === jobId ? current.state : INITIAL),
      }));
    };

    const finish = (phase: AiJobStreamPhase, error: AiJobStreamState["error"] = null) => {
      update((s) => ({ ...s, phase, error }));
      closed = true;
      source.close();
    };

    source.addEventListener("snapshot", (e) => {
      const job = parse(e as MessageEvent<string>);
      const status = String(job.status ?? "");
      update((s) => ({ ...s, phase: "live", status }));
    });
    source.addEventListener("status", (e) => {
      const data = parse(e as MessageEvent<string>);
      update((s) => ({ ...s, status: String(data.status) }));
    });
    source.addEventListener("step", (e) => {
      const data = parse(e as MessageEvent<string>);
      update((s) => ({ ...s, steps: [...s.steps, String(data.step)] }));
    });
    source.addEventListener("retrying", () => {
      update((s) => ({ ...s, text: "" }));
    });
    source.addEventListener("token", (e) => {
      const data = parse(e as MessageEvent<string>);
      update((s) => ({ ...s, text: s.text + String(data.delta) }));
    });
    source.addEventListener("completed", () => finish("completed"));
    source.addEventListener("failed", (e) => {
      const data = parse(e as MessageEvent<string>);
      finish("failed", { code: String(data.code), message: String(data.message) });
    });
    source.addEventListener("budget_exhausted", () =>
      finish("budget_exhausted", {
        code: "AI_BUDGET_EXHAUSTED",
        message: "The monthly AI token budget is exhausted.",
      }),
    );
    source.addEventListener("session_ended", () => finish("session_ended"));

    source.onerror = () => {
      if (closed) return;
      // If the server closed cleanly after sending a terminal snapshot without an event log,
      // settle based on the snapshot status instead of leaving the stream stuck open.
      if (source.readyState === EventSource.CLOSED) {
        setKeyed((current) => {
          const prev = current.jobId === jobId ? current.state : INITIAL;
          if (prev.status === "Completed") {
            return { jobId, state: { ...prev, phase: "completed" } };
          }
          if (prev.status === "Failed") {
            return {
              jobId,
              state: {
                ...prev,
                phase: "failed",
                error: prev.error ?? { code: "STREAM_CLOSED", message: "The AI job failed." },
              },
            };
          }
          if (prev.status === "BudgetExhausted") {
            return {
              jobId,
              state: {
                ...prev,
                phase: "budget_exhausted",
                error: {
                  code: "AI_BUDGET_EXHAUSTED",
                  message: "The monthly AI token budget is exhausted.",
                },
              },
            };
          }
          return current;
        });
      }
    };

    return () => {
      closed = true;
      source.close();
    };
  }, [jobId]);

  return jobId && keyed.jobId === jobId ? keyed.state : INITIAL;
}
