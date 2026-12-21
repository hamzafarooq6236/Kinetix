import { requireAdminSession } from "@/server/admin-service";
import { listHeldPrdScreenings } from "@/server/publication-service";
import {
  verificationErrorResponse,
  verificationJsonResponse,
} from "@/server/verification/http";
import { listAdminVerificationQueue } from "@/server/verification-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const active = await requireAdminSession(request.headers);
    const [queue, heldScreenings] = await Promise.all([
      listAdminVerificationQueue(active.account.id),
      listHeldPrdScreenings(active.account.id),
    ]);
    return verificationJsonResponse(
      {
        ...queue,
        heldScreenings,
        counts: {
          ...queue.counts,
          heldScreenings: heldScreenings.length,
          totalPending: queue.counts.totalPending + heldScreenings.length,
        },
      },
      200,
    );
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
