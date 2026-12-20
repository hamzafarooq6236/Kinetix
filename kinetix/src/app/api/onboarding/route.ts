import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthServiceError, requireSession } from "@/server/auth-service";
import {
  type OnboardingDraftInput,
  OnboardingServiceError,
  completeOnboardingRole,
  getOnboardingState,
  saveOnboardingDraft,
} from "@/server/onboarding-service";

export const runtime = "nodejs";

const roleSchema = z.enum(["Client", "Freelancer"]);

const draftFieldsSchema = z
  .object({
    displayName: z.string().optional(),
    timezone: z.string().optional(),
    classification: z.string().optional(),
    organizationName: z.string().nullable().optional(),
    contactName: z.string().nullable().optional(),
    contactPhone: z.string().nullable().optional(),
    organizationBio: z.string().nullable().optional(),
    headline: z.string().optional(),
    description: z.string().optional(),
    skills: z.array(z.string()).optional(),
    categories: z.array(z.string()).optional(),
    availability: z.string().optional(),
    minBudget: z.union([z.number(), z.string(), z.null()]).optional(),
    portfolioUrl: z.string().nullable().optional(),
    onboardingStep: z.number().int().min(1).max(4).optional(),
  })
  .strict();

const patchBodySchema = z.object({
  role: roleSchema.optional(),
  stepData: draftFieldsSchema,
});

const postBodySchema = z.object({
  role: roleSchema.optional(),
  finalData: draftFieldsSchema.optional(),
});

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function handleError(error: unknown): NextResponse {
  if (error instanceof AuthServiceError) {
    return jsonNoStore(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  if (error instanceof OnboardingServiceError) {
    return jsonNoStore(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.missingFields ? { missingFields: error.missingFields } : {}),
        },
      },
      error.status,
    );
  }
  return jsonNoStore(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected onboarding error occurred.",
      },
    },
    500,
  );
}

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const url = new URL(request.url);
    const roleParam = url.searchParams.get("role") ?? undefined;
    const state = await getOnboardingState(active.account.id, roleParam);
    return jsonNoStore(state, 200);
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
      400,
    );
  }

  const parsed = patchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Provide a valid stepData payload.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const targetRole =
      parsed.data.role ??
      (active.account.activeRole === "Freelancer" ? "Freelancer" : "Client");

    const state = await saveOnboardingDraft(
      active.account.id,
      targetRole,
      parsed.data.stepData as OnboardingDraftInput,
    );
    return jsonNoStore(state, 200);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  let rawBody: unknown = {};
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return jsonNoStore(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        400,
      );
    }
  }

  const parsed = postBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Provide a valid onboarding activation payload.",
        },
      },
      400,
    );
  }

  try {
    const active = await requireSession(request.headers);
    const targetRole =
      parsed.data.role ??
      (active.account.activeRole === "Freelancer" ? "Freelancer" : "Client");

    const result = await completeOnboardingRole(
      active.account.id,
      targetRole,
      parsed.data.finalData as OnboardingDraftInput | undefined,
    );
    return jsonNoStore(result, 200);
  } catch (error) {
    return handleError(error);
  }
}
