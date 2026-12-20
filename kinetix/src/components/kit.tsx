import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/system";
import { words } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PageHead({ title, sub, children, badge }: { title: string; sub?: string; children?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3"><h1 className="text-[1.75rem] leading-tight font-semibold break-words">{title}</h1>{badge}</div>
        {sub && <p className="mt-1.5 max-w-[72ch] text-[0.9375rem] text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, aside, children, flush, className }: { title: string; aside?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <div className="flex min-h-14 items-center justify-between gap-3 border-b px-5 py-3"><h2 className="text-[0.9375rem] font-semibold">{title}</h2>{aside}</div>
      <div className={flush ? "" : "p-5"}>{children}</div>
    </Card>
  );
}
export const Columns = ({ children }: { children: ReactNode }) => <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">{children}</div>;
export const Stack = ({ children }: { children: ReactNode }) => <div className="grid min-w-0 gap-5">{children}</div>;

const TONES: Record<string, string> = {
  ok: "bg-success-surface text-success", warn: "bg-warning-surface text-warning", bad: "bg-danger-surface text-danger", info: "bg-info-surface text-info", plain: "bg-muted text-muted-foreground",
};
const STATUS: Record<string, keyof typeof TONES> = {
  Approved: "ok", Active: "ok", Published: "ok", Clear: "ok", Accepted: "ok", Completed: "ok", Available: "ok", Invited: "ok",
  Pending: "warn", PendingScreening: "warn", PendingRetry: "warn", Held: "warn", NeedsHumanReview: "warn", Limited: "warn", Restricted: "warn",
  Rejected: "bad", Revoked: "bad", Failed: "bad", Suspended: "bad", Shortlisted: "info", Running: "info",
};
export const Tag = ({ children, tone = "plain" }: { children: ReactNode; tone?: string }) => <span className={cn("inline-flex h-6 w-fit shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap", TONES[tone])}>{children}</span>;
export const Status = ({ value }: { value: string }) => <Tag tone={STATUS[value]}>{words(value)}</Tag>;

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 border-b py-2.5 text-sm last:border-0"><span className="text-muted-foreground">{label}</span><strong className="num min-w-0 text-right font-medium break-words">{children}</strong></div>
);
const ICONS = { info: Info, warn: TriangleAlert, ok: CircleCheck, bad: CircleAlert };
export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "ok" | "bad"; title: string; children?: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div role="status" className={cn("mb-5 grid grid-cols-[auto_1fr] gap-x-3 rounded-lg px-4 py-3 text-sm leading-relaxed", TONES[tone])}>
      <Icon className="mt-0.5 size-4" aria-hidden="true" />
      <div className="min-w-0"><strong className="block font-semibold">{title}</strong><div className="text-foreground/80">{children}</div></div>
    </div>
  );
}
export const Empty = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => <EmptyState title={title} action={action}>{children}</EmptyState>;

export const TabLinks = ({ label, path, current, tabs }: { label: string; path: string; current: string; tabs: [string, string][] }) => (
  <nav aria-label={label} className="mb-6 flex gap-1 relative overflow-x-auto border-b">{tabs.map(([id, text]) => <Link key={id} href={`${path}?tab=${id}`} aria-current={id === current ? "page" : undefined} className={cn("-mb-px flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors duration-150", id === current ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{text}</Link>)}</nav>
);

const Shell = ({ id, label, hint, required, wide, children }: { id: string; label: string; hint?: string; required?: boolean; wide?: boolean; children: ReactNode }) => (
  <div className={cn("grid min-w-0 content-start gap-1.5", wide && "sm:col-span-2")}>
    <Label htmlFor={id} className="flex justify-between text-[0.8125rem] font-medium">{label}{required && <span className="text-xs font-normal text-muted-foreground">Required</span>}</Label>
    {children}
    {hint && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
  </div>
);
type Common = { label: string; hint?: string; wide?: boolean; name: string; id?: string };
export const Field = ({ label, hint, wide, id, ...props }: Common & ComponentProps<typeof Input>) => (
  <Shell id={id ?? props.name} {...{ label, hint, wide }} required={props.required}><Input id={id ?? props.name} aria-describedby={hint ? `${id ?? props.name}-hint` : undefined} className="text-base sm:text-sm" {...props} /></Shell>
);
export const Area = ({ label, hint, wide = true, id, ...props }: Common & ComponentProps<typeof Textarea>) => (
  <Shell id={id ?? props.name} {...{ label, hint, wide }} required={props.required}><Textarea id={id ?? props.name} aria-describedby={hint ? `${id ?? props.name}-hint` : undefined} className="min-h-21 text-base sm:text-sm" {...props} /></Shell>
);
export const Choice = ({ label, hint, wide, id, options, ...props }: Common & { options: readonly (string | [string, string])[] } & Omit<ComponentProps<typeof NativeSelect>, "size">) => (
  <Shell id={id ?? props.name} {...{ label, hint, wide }} required={props.required}>
    <NativeSelect id={id ?? props.name} {...props}>{options.map((o) => { const [value, text] = Array.isArray(o) ? o : [o, o]; return <NativeSelectOption key={value} value={value}>{text}</NativeSelectOption>; })}</NativeSelect>
  </Shell>
);
export const Check = ({ name, children, ...props }: { name: string; children: ReactNode } & ComponentProps<"input">) => (
  <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2 text-sm leading-relaxed"><input type="checkbox" name={name} className="mt-0.5 size-[18px] shrink-0 accent-foreground" {...props} /><span>{children}</span></label>
);
