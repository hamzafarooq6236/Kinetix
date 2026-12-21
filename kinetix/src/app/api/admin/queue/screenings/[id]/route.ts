import { z } from "zod";
import { requireAdminSession } from "@/server/admin-service";
import {
  publicationErrorResponse,
  publicationJsonResponse,
} from "@/server/publication/http";
import { decideHeldPrdScreening } from "@/server/publication-service";

export const runtime = "nodejs";

const decisionBodySchema = z
  .object({
    decision: z.enum(["Clear", "KeepHeld"]),
    reason: z.string(),
  })
  .strict();

/** Records a reasoned Admin decision (Clear or KeepHeld) on a held PRD screening. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return publicationJsonResponse(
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
    return publicationJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Provide decision (Clear or KeepHeld) and a mandatory reason.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireAdminSession(request.headers);
    const { id } = await context.params;
    const result = await decideHeldPrdScreening({
      adminId: active.account.id,
      screeningId: id,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
    });
    return publicationJsonResponse(result, 200);
  } catch (error) {
    return publicationErrorResponse(error);
  }
}
