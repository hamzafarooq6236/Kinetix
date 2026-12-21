import { z } from "zod";
import { requireSession } from "@/server/auth-service";
import {
  publicationErrorResponse,
  publicationJsonResponse,
} from "@/server/publication/http";
import { retryPrdScreening } from "@/server/publication-service";
import { invalidJsonResponse, readJsonBody } from "@/server/scoping/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const retryBodySchema = z
  .object({
    prdVersionId: z.string().trim().min(1).max(64),
  })
  .strict();

/** Retries CAP-07 screening for a PRD version strictly in PendingRetry status. */
export async function POST(request: Request, context: RouteContext) {
  const rawBody = await readJsonBody(request);
  if (rawBody === undefined) return invalidJsonResponse();

  const parsed = retryBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return publicationJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Provide the prdVersionId in PendingRetry status to retry screening.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    const result = await retryPrdScreening(
      active.account.id,
      id,
      parsed.data.prdVersionId,
    );
    const status = result.queued ? 202 : 200;
    return publicationJsonResponse(result, status);
  } catch (error) {
    return publicationErrorResponse(error);
  }
}
