"use client";
import { useState } from "react";
import { Avatar, Mono } from "@/components/system";
import { Button } from "@/components/ui/button";
import { AGENTS, fees } from "@/lib/demo";
import { rupees } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Adds supervised agents to a package and shows what the client pays and what the freelancer keeps. */
export function GigEditor() {
  const [title, setTitle] = useState("Next.js web app, built and tested in two weeks"), [price, setPrice] = useState(60000), [picked, setPicked] = useState(["scaffold-3", "qa-sentinel"]), [saved, setSaved] = useState(false);
  const compute = AGENTS.filter((a) => picked.includes(a.slug)).reduce((s, a) => s + a.price * 4, 0), f = fees(price);
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); setSaved(true); }} onChange={() => setSaved(false)}>
      <label className="grid gap-1.5 text-sm font-medium">Package title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} className="h-10 rounded-lg border border-input bg-card px-3 font-normal" /></label>
      <label className="grid max-w-56 gap-1.5 text-sm font-medium">Price (PKR)<input type="number" min={1000} step={500} value={price} onChange={(e) => setPrice(Number(e.target.value) || 0)} className="h-10 rounded-lg border border-input bg-card px-3 font-mono font-normal" /></label>
      <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-medium">Agents in this package</legend>
        {AGENTS.slice(0, 4).map((a) => <label key={a.slug} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", picked.includes(a.slug) && "border-foreground")}><input type="checkbox" checked={picked.includes(a.slug)} onChange={() => setPicked((l) => l.includes(a.slug) ? l.filter((x) => x !== a.slug) : [...l, a.slug])} className="size-4 accent-foreground" /><Avatar name={a.name} agent size={28} /><span className="min-w-0 flex-1"><span className="block font-mono text-sm">{a.name}</span><span className="text-xs text-muted-foreground">{rupees(a.price)} per {a.unit}, about 4 per package</span></span></label>)}
      </fieldset>
      <dl className="grid gap-1.5 rounded-lg bg-muted p-4 text-sm">
        <div className="flex justify-between"><dt className="text-muted-foreground">Client pays, with 8% fee</dt><dd><Mono>{rupees(f.clientPays)}</Mono></dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Expected agent compute</dt><dd><Mono>{rupees(compute)}</Mono></dd></div>
        <div className="flex justify-between border-t pt-1.5 font-medium"><dt>You keep, after your 8% fee and compute</dt><dd><Mono>{rupees(f.freelancerGets - compute)}</Mono></dd></div>
      </dl>
      <div className="flex items-center gap-3"><Button type="submit">Save package</Button>{saved && <p role="status" className="text-sm text-success">Saved to your sample profile.</p>}</div>
    </form>
  );
}
