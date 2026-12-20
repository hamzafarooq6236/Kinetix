import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading the workspace" className="grid gap-6">
      <Skeleton className="h-9 w-80" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4"><Skeleton className="h-48" /><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-72" />)}</div></div>
        <div className="grid content-start gap-4"><Skeleton className="h-80" /><Skeleton className="h-32" /></div>
      </div>
    </div>
  );
}
