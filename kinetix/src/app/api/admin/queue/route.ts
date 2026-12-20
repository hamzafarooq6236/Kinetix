import { requireAdminSession } from "@/server/admin-service";
import {
  verificationErrorResponse,
  verificationJsonResponse,
} from "@/server/verification/http";
import { listAdminVerificationQueue } from "@/server/verification-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const active = await requireAdminSession(request.headers);
    const queue = await listAdminVerificationQueue(active.account.id);
    return verificationJsonResponse(queue, 200);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
