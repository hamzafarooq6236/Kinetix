import { ClipboardCheck, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/brand";

const STEPS = [
  [ClipboardCheck, "Shape a brief into a reviewable project."],
  [Users, "See eligible talent with the reasons for each match."],
  [ShieldCheck, "Work only with confirmed, reviewed accounts."],
] as const;

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="border-b px-6 py-6 sm:px-14"><Link href="/signin" aria-label="Kinetix sign in" className="inline-flex"><Brand /></Link></header>
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        <section className="hidden flex-col justify-center bg-[#e9f0eb] px-16 py-12 lg:flex">
          <p className="max-w-[13ch] text-[43px] leading-[1.18] font-bold tracking-tight">Clear scope. Confident collaboration.</p>
          <p className="mt-6 max-w-[45ch] leading-relaxed text-muted-foreground">Bring your brief, find relevant talent, and agree what done looks like before work starts.</p>
          <ul className="mt-8 grid gap-5 border-t border-[#bcd0c3] pt-7 text-sm">
            {STEPS.map(([Icon, text]) => <li key={text} className="flex items-center gap-3"><Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />{text}</li>)}
          </ul>
        </section>
        <main className="flex justify-center px-6 py-10 sm:px-14 lg:items-center"><div className="w-full max-w-[430px]">{children}</div></main>
      </div>
    </div>
  );
}
