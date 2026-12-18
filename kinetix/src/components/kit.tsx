import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { words } from "@/lib/format";

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0"><h1 className="text-[27px] leading-tight font-bold tracking-tight text-balance break-words">{title}</h1>{sub && <p className="mt-2 max-w-[76ch] text-sm text-muted-foreground">{sub}</p>}</div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, aside, children, flush }: { title: string; aside?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <Card className="gap-0 overflow-hidden rounded-[10px] py-0 shadow-none ring-1 ring-border">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4"><h2 className="text-[17px] font-bold">{title}</h2>{aside}</div>
      <div className={flush ? "" : "p-5"}>{children}</div>
    </Card>
  );
}
export const Columns = ({ children }: { children: ReactNode }) => <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">{children}</div>;
export const Stack = ({ children }: { children: ReactNode }) => <div className="grid min-w-0 gap-5">{children}</div>;

const TONES: Record<string, string> = {
  ok: "bg-success-surface text-success", warn: "bg-warning-surface text-warning", bad: "bg-danger-surface text-danger", info: "bg-info-surface text-info", plain: "bg-muted text-muted-foreground",
};
const STATUS: Record<string, keyof typeof TONES> = {
  Approved: "ok", Active: "ok", Published: "ok", Clear: "ok", Accepted: "ok", Completed: "ok", Available: "ok", Invited: "ok",
  Pending: "warn", PendingScreening: "warn", PendingRetry: "warn", Held: "warn", NeedsHumanReview: "warn", Limited: "warn", Restricted: "warn",
  Rejected: "bad", Revoked: "bad", Failed: "bad", Suspended: "bad", Shortlisted: "info", Running: "info",
};
export const Tag = ({ children, tone = "plain" }: { children: ReactNode; tone?: string }) => <Badge className={`rounded px-2 py-1 text-[11px] font-bold ${TONES[tone]}`}>{children}</Badge>;
export const Status = ({ value }: { value: string }) => <Tag tone={STATUS[value]}>{words(value)}</Tag>;

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 border-b py-3 text-sm last:border-0"><span className="text-muted-foreground">{label}</span><strong className="min-w-0 text-right font-semibold break-words">{children}</strong></div>
);
export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "ok" | "bad"; title: string; children?: ReactNode }) {
  return <div role="status" className={`mb-5 rounded-[7px] border border-current/15 px-4 py-3.5 text-[13px] leading-relaxed ${TONES[tone]}`}><strong className="block">{title}</strong>{children}</div>;
}
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="grid justify-items-center gap-3 px-6 py-14 text-center"><h2 className="text-xl font-bold">{title}</h2><p className="max-w-md text-sm leading-relaxed text-muted-foreground">{children}</p>{action}</div>;
}

export const TabLinks = ({ label, path, current, tabs }: { label: string; path: string; current: string; tabs: [string, string][] }) => (
  <nav aria-label={label} className="mb-5 flex gap-1.5 overflow-x-auto border-b pb-3">{tabs.map(([id, text]) => <Link key={id} href={`${path}?tab=${id}`} aria-current={id === current ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center rounded-md px-4 text-[13px] font-semibold ${id === current ? "bg-secondary text-primary" : "text-muted-foreground hover:bg-muted"}`}>{text}</Link>)}</nav>
);

const Shell = ({ id, label, hint, required, wide, children }: { id: string; label: string; hint?: string; required?: boolean; wide?: boolean; children: ReactNode }) => (
  <div className={`grid min-w-0 content-start gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
    <Label htmlFor={id} className="flex justify-between text-[13px] font-bold">{label}{required && <span className="text-[11px] font-normal text-muted-foreground">Required</span>}</Label>
    {children}
    {hint && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
  </div>
);
type Common = { label: string; hint?: string; wide?: boolean; name: string; id?: string };
export const Field = ({ label, hint, wide, id, ...props }: Common & ComponentProps<typeof Input>) => (
  <Shell id={id ?? props.name} {...{ label, hint, wide }} required={props.required}><Input id={id ?? props.name} aria-describedby={hint ? `${id ?? props.name}-hint` : undefined} className="bg-card text-base sm:text-sm" {...props} /></Shell>
);
export const Area = ({ label, hint, wide = true, id, ...props }: Common & ComponentProps<typeof Textarea>) => (
  <Shell id={id ?? props.name} {...{ label, hint, wide }} required={props.required}><Textarea id={id ?? props.name} aria-describedby={hint ? `${id ?? props.name}-hint` : undefined} className="min-h-21 bg-card text-base sm:text-sm" {...props} /></Shell>
);
export const Choice = ({ label, hint, wide, id, options, ...props }: Common & { options: readonly (string | [string, string])[] } & Omit<ComponentProps<typeof NativeSelect>, "size">) => (
  <Shell id={id ?? props.name} {...{ label, hint, wide }} required={props.required}>
    <NativeSelect id={id ?? props.name} {...props}>{options.map((o) => { const [value, text] = Array.isArray(o) ? o : [o, o]; return <NativeSelectOption key={value} value={value}>{text}</NativeSelectOption>; })}</NativeSelect>
  </Shell>
);
export const Check = ({ name, children, ...props }: { name: string; children: ReactNode } & ComponentProps<"input">) => (
  <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2 text-[13px] leading-relaxed"><input type="checkbox" name={name} className="mt-0.5 size-[18px] shrink-0 accent-primary" {...props} /><span>{children}</span></label>
);
