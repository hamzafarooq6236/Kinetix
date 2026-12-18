import Link from "next/link";

export const heading = "text-[27px] leading-tight font-bold tracking-tight";
export const textLink = "mt-4 inline-flex min-h-11 items-center text-[13px] text-primary underline underline-offset-3";

const TABS = [["signin", "Sign in"], ["register", "Create account"]] as const;

export const AuthTabs = ({ current }: { current: (typeof TABS)[number][0] }) => (
  <nav aria-label="Account access" className="my-6 flex gap-1.5 border-b pb-3">
    {TABS.map(([id, label]) => (
      <Link key={id} href={`/${id}`} aria-current={current === id ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-md px-4 text-[13px] font-semibold ${current === id ? "bg-secondary text-primary" : "text-muted-foreground"}`}>{label}</Link>
    ))}
  </nav>
);

export const OutboxLink = () => process.env.MAIL_OUTBOX === "1" && (
  <p className="mt-4 text-xs text-muted-foreground">Demonstration mode: emails are kept in the <Link className="text-primary underline" href="/outbox">local outbox</Link>.</p>
);
