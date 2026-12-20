import { z } from "zod";
import { requireSession } from "@/server/auth-service";
import {
  verificationErrorResponse,
  verificationJsonResponse,
} from "@/server/verification/http";
import {
  listOwnerVerificationState,
  submitIdentityRequest,
} from "@/server/verification-service";

export const runtime = "nodejs";

const submitIdentitySchema = z
  .object({
    reference: z.string(),
    syntheticDeclared: z.boolean(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const state = await listOwnerVerificationState(active.account.id);
    return verificationJsonResponse(state, 200);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}

export async function POST(request: Request) {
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

  const parsed = submitIdentitySchema.safeParse(rawBody);
  if (!parsed.success) {
    return verificationJsonResponse(
      {
        error: {
          code: "INVALID_INPUT",
          message:
            "Provide a synthetic MOCK-* reference and explicit syntheticDeclared boolean.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const created = await submitIdentityRequest(active.account.id, parsed.data);
    return verificationJsonResponse({ request: created }, 201);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
