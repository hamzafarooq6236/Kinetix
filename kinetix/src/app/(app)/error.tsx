"use client";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return <div role="alert" className="grid justify-items-center gap-3 px-6 py-16 text-center"><h1 className="text-xl font-semibold">This page could not load</h1><p className="max-w-md text-sm text-muted-foreground">Your saved records are unchanged. Try again, or go back to your dashboard.</p><Button onClick={reset}>Try again</Button></div>;
}
