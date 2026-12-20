import { z } from "zod";
import { requireAdminSession } from "@/server/admin-service";
import {
  verificationErrorResponse,
  verificationJsonResponse,
} from "@/server/verification/http";
import { decideCompetenceEvidence } from "@/server/verification-service";

export const runtime = "nodejs";

const decisionBodySchema = z
  .object({
    decision: z.enum(["Approved", "Rejected", "Revoked"]),
    reason: z.string(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return verificationJsonResponse(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      400,
    );
  }

  const parsed = decisionBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return verificationJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message:
            "Provide decision (Approved, Rejected, or Revoked) and a mandatory reason.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireAdminSession(request.headers);
    const { id } = await context.params;
    const result = await decideCompetenceEvidence({
      adminId: active.account.id,
      evidenceId: id,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
    });
    return verificationJsonResponse(result, 200);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
