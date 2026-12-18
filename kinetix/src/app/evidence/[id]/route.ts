import { currentAccount } from "@/lib/session";
import { openEvidence } from "@/server/verification-service";

/** Seeded demonstration evidence has a record but no stored file, which also answers "not found". */
const missing = (e: NodeJS.ErrnoException) => {
  if (e?.code === "ENOENT") return null;
  throw e;
};

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await currentAccount();
  const allowed = a && (!a.isAdmin || a.status === "Active");
  const file = allowed ? await openEvidence(a, (await params).id).catch(missing) : null;
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: { "Content-Type": file.mime, "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "private, no-store" },
  });
}
