import Link from "next/link";
import { cn } from "@/lib/utils";

export const heading = "text-[1.75rem] leading-tight font-semibold tracking-tight";
export const textLink = "mt-4 inline-flex min-h-11 items-center text-sm underline underline-offset-4 hover:text-muted-foreground";

const TABS = [["signin", "Sign in"], ["register", "Create account"]] as const;

export const AuthTabs = ({ current }: { current: (typeof TABS)[number][0] }) => (
  <nav aria-label="Account access" className="my-6 inline-flex rounded-lg border bg-card p-0.5">
    {TABS.map(([id, label]) => (
      <Link key={id} href={`/${id}`} aria-current={current === id ? "page" : undefined}
        className={cn("flex h-9 items-center rounded-md px-4 text-sm font-medium transition-colors duration-150", current === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{label}</Link>
    ))}
  </nav>
);

export const OutboxLink = () => process.env.MAIL_OUTBOX === "1" && (
  <p className="mt-4 text-xs text-muted-foreground">Demonstration mode: emails are kept in the <Link className="text-foreground underline" href="/outbox">local outbox</Link>.</p>
);
