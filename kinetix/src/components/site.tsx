"use client";
import { LayoutGroup, motion, MotionConfig, useReducedMotion } from "framer-motion";
import { CircleCheck, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { Mono, Worker } from "@/components/system";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SiteHeader({ signedIn }: { signedIn?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-4 sm:gap-6 sm:px-6">
        <Link href="/" aria-label="Kinetix home"><Brand compact /></Link>
        <nav aria-label="Site" className="hidden items-center gap-1 text-sm md:flex">
          {[["/#how", "How it works"], ["/discover", "Discover"], ["/#pricing", "Pricing"], ["/#faq", "Questions"]].map(([href, l]) => <Link key={href} href={href} className="rounded-md px-3 py-2 text-muted-foreground hover:text-foreground">{l}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {signedIn ? <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>Dashboard</Link> : <>
            <Link href="/signin" className={buttonVariants({ variant: "ghost", size: "sm" })}>Sign in</Link>
            <Link href="/register" className={buttonVariants({ variant: "lime", size: "sm" })}>Post a project</Link>
          </>}
        </div>
      </div>
    </header>
  );
}

type Card = { id: string; title: string; who: string; agent?: boolean; with?: string };
const CARDS: Card[] = [
  { id: "KX-101", title: "Sign-in and database scaffold", who: "Scaffold-3", agent: true, with: "Sana Iqbal" },
  { id: "KX-102", title: "Event data model", who: "Sana Iqbal" },
  { id: "KX-105", title: "Registration tests", who: "QA Sentinel", agent: true, with: "Sana Iqbal" },
  { id: "KX-106", title: "Event page copy", who: "Copy Draft Pro", agent: true, with: "Eman Saeed" },
];
// Each frame says which column every card is in: 0 to do, 1 working, 2 waiting for a person, 3 done.
const FRAMES = [[1, 1, 0, 0], [2, 1, 1, 0], [3, 1, 1, 1], [3, 2, 2, 1], [3, 3, 2, 2], [3, 3, 3, 3]];
const COLS = ["To do", "Working", "Needs a person", "Done"];

/** The hero's sample project. It loops, can be paused, and starts paused for reduced motion. */
export function LiveBoard() {
  const reduce = useReducedMotion(), [frame, setFrame] = useState(2), [playing, setPlaying] = useState(true);
  useEffect(() => { if (reduce) setPlaying(false); }, [reduce]);
  useEffect(() => { if (!playing) return; const t = setInterval(() => setFrame((f) => (f + 1) % FRAMES.length), 2200); return () => clearInterval(t); }, [playing]);
  const at = FRAMES[frame];
  return (
    <MotionConfig reducedMotion="user">
      <figure className="rounded-2xl border bg-card p-3 shadow-[0_24px_60px_-28px_rgb(11_13_18/0.35)]">
        <figcaption className="flex items-center justify-between gap-3 px-1 pb-3">
          <span className="text-sm"><span className="font-medium">Campus Society Event Portal</span><span className="text-muted-foreground"> · sample project</span></span>
          <button type="button" onClick={() => setPlaying((p) => !p)} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={playing ? "Pause the demonstration" : "Play the demonstration"}>{playing ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}{playing ? "Pause" : "Play"}</button>
        </figcaption>
        <LayoutGroup>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-hidden="true">
            {COLS.map((c, col) => (
              <div key={c} className={cn("min-h-40 rounded-xl p-1.5 sm:min-h-72", col === 2 ? "bg-lime/25 ring-1 ring-lime" : "bg-muted/70")}>
                <p className="px-1.5 pt-1 pb-2 text-[11px] font-medium text-muted-foreground">{c}</p>
                <div className="grid gap-1.5">{CARDS.filter((_, i) => at[i] === col).map((k) => (
                  <motion.div key={k.id} layout layoutId={`hero-${k.id}`} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="grid gap-2 rounded-lg border bg-card p-2">
                    <span className="flex items-center justify-between"><Mono className="text-[10px] text-muted-foreground">{k.id}</Mono>{col === 3 && <CircleCheck className="size-3.5 text-success" />}</span>
                    <span className="text-xs leading-snug font-medium">{k.title}</span>
                    <Worker name={k.who} agent={k.agent} size={20} />
                    {col === 3 && k.with && <span className="text-[10px] text-muted-foreground">Approved by {k.with}</span>}
                  </motion.div>
                ))}</div>
              </div>
            ))}
          </div>
        </LayoutGroup>
        <p className="sr-only">Sample board. Agent tasks move to a person for approval before they count as done.</p>
      </figure>
    </MotionConfig>
  );
}
