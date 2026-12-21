import { requireAdminSession } from "@/server/admin-service";
import {
  publicationErrorResponse,
  publicationJsonResponse,
} from "@/server/publication/http";
import { listHeldPrdScreenings } from "@/server/publication-service";

export const runtime = "nodejs";

/** Lists all held PRD postings awaiting Admin review (oldest first). */
export async function GET(request: Request) {
  try {
    const active = await requireAdminSession(request.headers);
    const heldScreenings = await listHeldPrdScreenings(active.account.id);
    return publicationJsonResponse(
      {
        heldScreenings,
        counts: { held: heldScreenings.length },
      },
      200,
    );
  } catch (error) {
    return publicationErrorResponse(error);
  }
}
