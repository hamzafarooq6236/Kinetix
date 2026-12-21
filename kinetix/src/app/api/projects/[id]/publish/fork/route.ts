import { z } from "zod";
import { requireSession } from "@/server/auth-service";
import {
  publicationErrorResponse,
  publicationJsonResponse,
} from "@/server/publication/http";
import { forkDraftFromHeldVersion } from "@/server/publication-service";
import { invalidJsonResponse, readJsonBody } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const forkBodySchema = z
  .object({
    prdVersionId: z.string().trim().min(1).max(64),
  })
  .strict();

/** Forks the mutable working draft from an immutable Held PRD version so the Client can revise v(n+1). */
export async function POST(request: Request, context: RouteContext) {
  const rawBody = await readJsonBody(request);
  if (rawBody === undefined) return invalidJsonResponse();

  const parsed = forkBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return publicationJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Provide the held prdVersionId to fork into an editable draft.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await forkDraftFromHeldVersion(
      active.account.id,
      id,
      parsed.data.prdVersionId,
    );
    return publicationJsonResponse(result, 200);
  } catch (error) {
    return publicationErrorResponse(error);
  }
}
