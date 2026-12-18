"use client";
import { startTransition, useActionState, useState, type ComponentProps, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export type ActionState = { error?: string; message?: string } | null;
type Props = {
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  children?: ReactNode; submit?: string; pending?: string; hidden?: Record<string, string>;
  variant?: ComponentProps<typeof Button>["variant"]; size?: ComponentProps<typeof Button>["size"]; full?: boolean; className?: string; footer?: ReactNode;
};

// The server checks the same limit. This check keeps the form usable when the request itself would be refused.
const MAX_UPLOAD = 10 * 1024 * 1024;

/** Runs a server action, keeps the entered values after an error and announces the outcome. */
export function ActionForm({ action, children, submit, pending = "Working...", hidden, variant, size, full, className, footer }: Props) {
  const [result, dispatch, busy] = useActionState(action, null);
  const [tooLarge, setTooLarge] = useState(false);
  const state: ActionState = tooLarge ? { error: "The file is larger than 10 MB." } : result;
  return (
    <form className={className ?? "grid gap-4"} aria-busy={busy} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      const oversized = [...data.values()].some((v) => v instanceof File && v.size > MAX_UPLOAD);
      setTooLarge(oversized);
      if (!busy && !oversized) startTransition(() => dispatch(data));
    }}>
      {Object.entries(hidden ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      {state?.error && <Alert role="alert" className="border-danger/30 bg-danger-surface text-danger"><AlertDescription className="text-danger">{state.error}</AlertDescription></Alert>}
      {state?.message && <Alert role="status" className="border-success/30 bg-success-surface text-success"><AlertDescription className="text-success">{state.message}</AlertDescription></Alert>}
      {submit && <Button type="submit" variant={variant} size={size} disabled={busy} className={full ? "w-full" : "w-fit"}>{busy ? pending : submit}</Button>}
      {footer}
    </form>
  );
}
