"use client";
import { CircleCheck, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Mono } from "@/components/system";
import { Button, buttonVariants } from "@/components/ui/button";
import { fees } from "@/lib/demo";
import { rupees } from "@/lib/format";

/** Funds one milestone in the simulated wallet. No money moves. */
export function FundMilestone({ base, human, compute, title }: { base: number; human: number; compute: number; title: string }) {
  const [state, setState] = useState<"ready" | "confirm" | "busy" | "done">("ready"), f = fees(base);
  if (state === "done") return (
    <div role="status" className="grid gap-3 rounded-xl border bg-card p-5">
      <p className="flex items-center gap-2 font-semibold"><CircleCheck className="size-5 text-success" aria-hidden="true" />{rupees(f.clientPays)} is held in escrow for {title}</p>
      <p className="text-sm text-muted-foreground">Work on this milestone can start. The money is released only when you accept the milestone. This was a simulated payment.</p>
      <Link href="/workspace/campus-portal" className={buttonVariants({ className: "w-fit" })}>Back to the workspace</Link>
    </div>
  );
  return (
    <section aria-labelledby="pay" className="grid gap-5 rounded-xl border bg-card p-5">
      <h2 id="pay" className="font-semibold">Payment</h2>
      <dl className="grid gap-2 text-sm">
        {[["Freelancer work", human], ["Agent compute, capped", compute]].map(([l, v]) => <div key={String(l)} className="flex justify-between gap-4"><dt className="text-muted-foreground">{l}</dt><dd><Mono>{rupees(Number(v))}</Mono></dd></div>)}
        <div className="flex justify-between gap-4 border-t pt-2"><dt>Milestone amount</dt><dd><Mono>{rupees(base)}</Mono></dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Platform fee, 8%</dt><dd><Mono>{rupees(f.platform)}</Mono></dd></div>
        <div className="flex justify-between gap-4 border-t pt-3 text-base font-semibold"><dt>You pay</dt><dd><Mono className="text-lg">{rupees(f.clientPays)}</Mono></dd></div>
      </dl>
      <p className="text-xs leading-relaxed text-muted-foreground">The freelancer receives {rupees(f.freelancerGets)}: the milestone amount less their own 8% fee. Both fees use the same amount.</p>
      <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-medium">Pay with</legend>
        <label className="flex items-center gap-3 rounded-lg border border-foreground p-3 text-sm"><input type="radio" name="method" defaultChecked className="accent-foreground" /><span><span className="block font-medium">Simulated wallet</span><span className="text-muted-foreground">Kinetix is a prototype. No real money moves.</span></span></label>
      </fieldset>
      {state === "confirm" || state === "busy" ? (
        <div className="grid gap-3 rounded-lg bg-muted p-4 text-sm"><p>Hold <strong>{rupees(f.clientPays)}</strong> in escrow for {title}?</p>
          <div className="flex flex-wrap gap-2"><Button variant="lime" disabled={state === "busy"} onClick={() => { setState("busy"); setTimeout(() => setState("done"), 700); }}>{state === "busy" ? "Holding the payment" : "Yes, fund it"}</Button><Button variant="ghost" onClick={() => setState("ready")}>Cancel</Button></div></div>
      ) : <Button variant="lime" size="lg" onClick={() => setState("confirm")}><Lock />Fund milestone, {rupees(f.clientPays)}</Button>}
    </section>
  );
}
