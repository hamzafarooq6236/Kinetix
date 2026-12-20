import Link from "next/link";
import { Brand } from "@/components/brand";
import { Worker } from "@/components/system";
import { ThemeToggle } from "@/components/theme-toggle";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <section aria-hidden="true" className="relative hidden flex-col justify-between overflow-hidden bg-[#0b0d12] p-12 text-[#f2f2ef] lg:flex">
        <Link href="/" tabIndex={-1} className="w-fit"><Brand /></Link>
        <div className="grid gap-8">
          <p className="max-w-[16ch] text-[2.5rem] leading-[1.08] font-semibold tracking-[-0.03em]">People decide. Agents do the repetitive work.</p>
          <div className="grid max-w-sm gap-3 rounded-xl border border-[#252a35] bg-[#12151c] p-4 text-sm">
            <p className="font-mono text-xs text-[#a0a6b2]">KX-103 · waiting for you</p>
            <p>Registration with one seat per student</p>
            <div className="[&_.text-muted-foreground]:text-[#a0a6b2] [&_.bg-foreground]:bg-[#f2f2ef] [&_.text-background]:text-[#0b0d12]"><Worker name="Scaffold-3" agent version="3.2" size={26} sub="Reviewed by Sana Iqbal" /></div>
            <span className="inline-flex h-8 w-fit items-center rounded-md bg-[#c6f432] px-3 text-xs font-medium text-[#0b0d12]">Approve</span>
          </div>
        </div>
        <p className="text-sm text-[#a0a6b2]">An academic prototype. Payments are simulated in PKR.</p>
      </section>
      <div className="flex flex-col">
        <header className="flex h-16 items-center justify-between px-6 sm:px-10"><Link href="/" aria-label="Kinetix home" className="lg:invisible"><Brand /></Link><ThemeToggle /></header>
        <main id="main" className="flex flex-1 justify-center px-6 pt-6 pb-16 sm:px-10 lg:items-center lg:pt-0"><div className="w-full max-w-[420px]">{children}</div></main>
      </div>
    </div>
  );
}
