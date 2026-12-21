"use client";

import { useEffect, useState } from "react";

export type AiJobStreamPhase = "connecting" | "live" | "completed" | "failed" | "budget_exhausted" | "session_ended";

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

/** Follows `/api/ai/jobs/[id]/stream` live: status, step events and streamed token chunks. */
export function useAiJobStream(jobId: string | null): AiJobStreamState {
  const [state, setState] = useState<AiJobStreamState>(INITIAL);

  useEffect(() => {
    if (!jobId) return;
    const source = new EventSource(`/api/ai/jobs/${encodeURIComponent(jobId)}/stream`);
    const parse = (event: MessageEvent<string>) => JSON.parse(event.data) as Record<string, unknown>;
    const finish = (phase: AiJobStreamPhase, error: AiJobStreamState["error"] = null) => {
      setState((s) => ({ ...s, phase, error }));
      source.close();
    };

    source.addEventListener("snapshot", (e) => {
      const job = parse(e as MessageEvent<string>);
      setState((s) => ({ ...s, phase: "live", status: String(job.status) }));
    });
    source.addEventListener("status", (e) => {
      const data = parse(e as MessageEvent<string>);
      setState((s) => ({ ...s, status: String(data.status) }));
    });
    source.addEventListener("step", (e) => {
      const data = parse(e as MessageEvent<string>);
      setState((s) => ({ ...s, steps: [...s.steps, String(data.step)] }));
    });
    source.addEventListener("retrying", () => {
      setState((s) => ({ ...s, text: "" }));
    });
    source.addEventListener("token", (e) => {
      const data = parse(e as MessageEvent<string>);
      setState((s) => ({ ...s, text: s.text + String(data.delta) }));
    });
    source.addEventListener("completed", () => finish("completed"));
    source.addEventListener("failed", (e) => {
      const data = parse(e as MessageEvent<string>);
      finish("failed", { code: String(data.code), message: String(data.message) });
    });
    source.addEventListener("budget_exhausted", () =>
      finish("budget_exhausted", { code: "AI_BUDGET_EXHAUSTED", message: "AI budget exhausted." }),
    );
    source.addEventListener("session_ended", () => finish("session_ended"));

    return () => source.close();
  }, [jobId]);

  return jobId ? state : INITIAL;
}
