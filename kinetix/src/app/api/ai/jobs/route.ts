import { z } from "zod";
import { submitAiJob } from "@/server/ai-service";
import { aiErrorResponse, aiJsonResponse } from "@/server/ai/http";
import { requireSession } from "@/server/auth-service";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    functionId: z.string().min(1),
    input: z.unknown(),
  })
  .strict();

/** Submits an AI job; acknowledged with 202 + job id while the worker runs it in the background. */
export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return aiJsonResponse(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
      400,
    );
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return aiJsonResponse(
      { error: { code: "INVALID_INPUT", message: "Provide functionId and input." } },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const submission = await submitAiJob({
      accountId: active.account.id,
      functionId: parsed.data.functionId,
      input: parsed.data.input,
    });
    return aiJsonResponse(submission, submission.deduplicated ? 200 : 202);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
