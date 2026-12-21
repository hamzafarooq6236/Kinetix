"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS } from "./field-styles";

export function NewProjectForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Give the project a working title.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setError(body?.error?.message ?? "The project could not be created.");
        setPending(false);
        return;
      }
      router.push(`/projects/${encodeURIComponent(body.project.id)}/prd`);
    } catch {
      setError("The project could not be created. Check your connection.");
      setPending(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <label htmlFor="new-project-title" className={LABEL_CLASS}>
          Working title
        </label>
        <input
          id="new-project-title"
          type="text"
          maxLength={140}
          value={title}
          placeholder="e.g. Multi-branch pharmacy POS"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "new-project-error" : undefined}
          onChange={(event) => setTitle(event.target.value)}
          className={`${FIELD_CLASS} mt-1.5`}
        />
      </div>
      <button type="submit" disabled={pending} className={`${PRIMARY_BUTTON_CLASS} shrink-0`}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {pending ? "Creating…" : "Start PRD"}
      </button>
      {error ? (
        <p id="new-project-error" role="alert" className="text-sm text-[var(--color-fail)] sm:basis-full">
          {error}
        </p>
      ) : null}
    </form>
  );
}
