import { requireSession } from "@/server/auth-service";
import { EVIDENCE_MAX_BYTES } from "@/server/rules/verification";
import {
  verificationErrorResponse,
  verificationJsonResponse,
} from "@/server/verification/http";
import {
  listOwnerVerificationState,
  uploadCompetenceEvidence,
} from "@/server/verification-service";

export const runtime = "nodejs";

const MAX_MULTIPART_CONTENT_LENGTH = EVIDENCE_MAX_BYTES + 512 * 1024;

function parseSkillsFromFormData(formData: FormData): string[] {
  const rawValues = formData.getAll("skills");
  const skills: string[] = [];

  for (const entry of rawValues) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === "string" && item.trim()) {
              skills.push(item.trim());
            }
          }
          continue;
        }
      } catch {
        // Fall through to comma-separated parsing
      }
    }

    for (const part of trimmed.split(",")) {
      const cleaned = part.trim();
      if (cleaned) {
        skills.push(cleaned);
      }
    }
  }

  return skills;
}

function readOptionalFormString(
  formData: FormData,
  key: string,
): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const state = await listOwnerVerificationState(active.account.id);
    return verificationJsonResponse(
      {
        identityStatus: state.identityStatus,
        hasFreelancerProfile: state.hasFreelancerProfile,
        competenceEvidences: state.competenceEvidences,
      },
      200,
    );
  } catch (error) {
    return verificationErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const active = await requireSession(request.headers);

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_MULTIPART_CONTENT_LENGTH
      ) {
        return verificationJsonResponse(
          {
            error: {
              code: "EVIDENCE_TOO_LARGE",
              message: "Competence evidence file must be 10 MB or smaller.",
            },
          },
          413,
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return verificationJsonResponse(
        {
          error: {
            code: "INVALID_MULTIPART",
            message:
              "Upload must be sent as multipart/form-data with metadata and a file field.",
          },
        },
        400,
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return verificationJsonResponse(
        {
          error: {
            code: "EVIDENCE_MISSING",
            message: "Attach a PDF, PNG, or JPEG evidence file to upload.",
          },
        },
        400,
      );
    }

    if (file.size > EVIDENCE_MAX_BYTES) {
      return verificationJsonResponse(
        {
          error: {
            code: "EVIDENCE_TOO_LARGE",
            message: "Competence evidence file must be 10 MB or smaller.",
          },
        },
        413,
      );
    }

    const title = readOptionalFormString(formData, "title") ?? "";
    const issuer = readOptionalFormString(formData, "issuer") ?? "";
    const issueDate = readOptionalFormString(formData, "issueDate") ?? "";
    const expiryDate = readOptionalFormString(formData, "expiryDate");
    const reference = readOptionalFormString(formData, "reference");
    const issuerScore = readOptionalFormString(formData, "issuerScore");
    const skills = parseSkillsFromFormData(formData);

    const buffer = Buffer.from(await file.arrayBuffer());
    const evidence = await uploadCompetenceEvidence(active.account.id, {
      title,
      issuer,
      skills,
      issueDate,
      expiryDate,
      reference,
      issuerScore,
      buffer,
      fileName: file.name,
      declaredMime: file.type,
    });

    return verificationJsonResponse({ evidence }, 201);
  } catch (error) {
    return verificationErrorResponse(error);
  }
}
