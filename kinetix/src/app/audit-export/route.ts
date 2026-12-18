import { currentAccount } from "@/lib/session";
import { exportAudit } from "@/server/audit-service";
import { UserError } from "@/server/infra/errors";

/** Uses POST because the SameSite=Lax session cookie is not sent with another site's POST. */
export async function POST(request: Request) {
  const a = await currentAccount();
  if (!a?.isAdmin || a.status !== "Active") return new Response("Not found", { status: 404 });
  const data = await request.formData();
  try {
    const csv = await exportAudit(a.id, String(data.get("purpose") ?? ""), String(data.get("action") ?? "") || undefined);
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="kinetix-audit.csv"', "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof UserError) return new Response(e.message, { status: 400 });
    throw e;
  }
}
