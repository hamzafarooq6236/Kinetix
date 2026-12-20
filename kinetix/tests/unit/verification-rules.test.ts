import { describe, expect, it } from "vitest";
import {
  ALLOWED_EVIDENCE_MIMES,
  EVIDENCE_MAX_BYTES,
  VerificationRuleError,
  getUtcStartOfDay,
  isEvidenceExpired,
  normalizeDeclaredEvidenceMime,
  sanitizeDownloadFilename,
  validateDecisionReason,
  validateEvidenceFileSize,
  validateEvidenceMetadata,
  validateMockIdentitySubmission,
} from "@/server/rules/verification";

describe("verification pure rules (R04, R05)", () => {
  describe("validateMockIdentitySubmission", () => {
    it("normalizes valid MOCK-* references to trimmed uppercase when syntheticDeclared is true", () => {
      const result = validateMockIdentitySubmission({
        reference: "  mock-cnic-2026-0042  ",
        syntheticDeclared: true,
      });

      expect(result).toEqual({
        reference: "MOCK-CNIC-2026-0042",
        syntheticDeclared: true,
      });
    });

    it("accepts boundary lengths of 3 and 40 characters after MOCK-", () => {
      expect(
        validateMockIdentitySubmission({
          reference: "MOCK-ABC",
          syntheticDeclared: true,
        }).reference,
      ).toBe("MOCK-ABC");

      const maxSuffix = "A".repeat(40);
      expect(
        validateMockIdentitySubmission({
          reference: `MOCK-${maxSuffix}`,
          syntheticDeclared: true,
        }).reference,
      ).toBe(`MOCK-${maxSuffix}`);
    });

    it("rejects references that do not match /^MOCK-[A-Z0-9-]{3,40}$/", () => {
      const invalidRefs = [
        "",
        "MOCK-",
        "MOCK-12", // too short (< 3 chars after prefix)
        `MOCK-${"A".repeat(41)}`, // too long (> 40 chars after prefix)
        "CNIC-42101-1234567-1",
        "MOCK_1234", // underscore not allowed
        "MOCK-123 456", // spaces not allowed
        "TEST-MOCK-123",
      ];

      for (const reference of invalidRefs) {
        expect(() =>
          validateMockIdentitySubmission({ reference, syntheticDeclared: true }),
        ).toThrowError(VerificationRuleError);

        try {
          validateMockIdentitySubmission({ reference, syntheticDeclared: true });
        } catch (err) {
          expect(err).toBeInstanceOf(VerificationRuleError);
          expect((err as VerificationRuleError).code).toBe(
            "INVALID_IDENTITY_REFERENCE",
          );
        }
      }
    });

    it("rejects submissions without an explicit syntheticDeclared === true", () => {
      expect(() =>
        validateMockIdentitySubmission({
          reference: "MOCK-USER-9001",
          syntheticDeclared: false,
        }),
      ).toThrowError(VerificationRuleError);

      try {
        validateMockIdentitySubmission({
          reference: "MOCK-USER-9001",
          syntheticDeclared: false,
        });
      } catch (err) {
        expect((err as VerificationRuleError).code).toBe(
          "SYNTHETIC_DECLARATION_REQUIRED",
        );
      }
    });
  });

  describe("evidence size, MIME, and filename hygiene", () => {
    it("exports exact 10 MB cap and allowed MIME set (PDF, PNG, JPEG)", () => {
      expect(EVIDENCE_MAX_BYTES).toBe(10 * 1024 * 1024);
      expect(ALLOWED_EVIDENCE_MIMES).toEqual(
        new Set(["application/pdf", "image/png", "image/jpeg"]),
      );
    });

    it("validates non-empty evidence byte sizes up to exactly 10 MB", () => {
      expect(() => validateEvidenceFileSize(1)).not.toThrow();
      expect(() => validateEvidenceFileSize(EVIDENCE_MAX_BYTES)).not.toThrow();

      expect(() => validateEvidenceFileSize(0)).toThrowError(
        VerificationRuleError,
      );
      expect(() => validateEvidenceFileSize(EVIDENCE_MAX_BYTES + 1)).toThrowError(
        VerificationRuleError,
      );

      try {
        validateEvidenceFileSize(EVIDENCE_MAX_BYTES + 1);
      } catch (err) {
        expect((err as VerificationRuleError).code).toBe("EVIDENCE_TOO_LARGE");
      }
    });

    it("normalizes declared MIME aliases and ignores empty or octet-stream", () => {
      expect(normalizeDeclaredEvidenceMime("IMAGE/JPG")).toBe("image/jpeg");
      expect(normalizeDeclaredEvidenceMime("  application/pdf ")).toBe(
        "application/pdf",
      );
      expect(normalizeDeclaredEvidenceMime("application/octet-stream")).toBeNull();
      expect(normalizeDeclaredEvidenceMime("")).toBeNull();
      expect(normalizeDeclaredEvidenceMime(undefined)).toBeNull();
    });

    it("sanitizes unsafe download filenames against header/path injection", () => {
      expect(sanitizeDownloadFilename("../../etc/passwd.pdf")).toBe(
        "passwd.pdf",
      );
      expect(
        sanitizeDownloadFilename('cert"\r\nX-Injected: evil; name.pdf'),
      ).toBe("cert_X-Injected_evil_name.pdf");
      expect(sanitizeDownloadFilename("   ...   ", "pdf")).toBe("evidence.pdf");
      expect(sanitizeDownloadFilename("AWS Developer 2026 (Final).pdf")).toBe(
        "AWS_Developer_2026_Final.pdf",
      );
    });
  });

  describe("validateDecisionReason", () => {
    it("trims and normalizes valid reasons of 5+ chars", () => {
      expect(
        validateDecisionReason("   Verified   synthetic   MOCK reference   "),
      ).toBe("Verified synthetic MOCK reference");
    });

    it("rejects empty, whitespace-only, or short (< 5 char) reasons", () => {
      for (const bad of ["", "    ", "ok", "1234", "  a  b  "]) {
        expect(() => validateDecisionReason(bad)).toThrowError(
          VerificationRuleError,
        );
        try {
          validateDecisionReason(bad);
        } catch (err) {
          expect((err as VerificationRuleError).code).toBe(
            "INVALID_DECISION_REASON",
          );
        }
      }
    });
  });

  describe("isEvidenceExpired & UTC date comparisons", () => {
    it("returns false when expiryDate is null or undefined", () => {
      expect(isEvidenceExpired(null, new Date("2026-12-21T12:00:00Z"))).toBe(
        false,
      );
      expect(isEvidenceExpired(undefined, new Date("2026-12-21T12:00:00Z"))).toBe(
        false,
      );
    });

    it("compares at UTC date granularity: yesterday is expired, today and tomorrow are not", () => {
      const now = new Date("2026-12-21T23:59:59.999Z");
      expect(getUtcStartOfDay(now).toISOString()).toBe(
        "2026-12-21T00:00:00.000Z",
      );

      expect(isEvidenceExpired(new Date("2026-12-20T00:00:00.000Z"), now)).toBe(
        true,
      );
      expect(isEvidenceExpired(new Date("2026-12-21T00:00:00.000Z"), now)).toBe(
        false,
      );
      expect(isEvidenceExpired(new Date("2026-12-22T00:00:00.000Z"), now)).toBe(
        false,
      );
    });
  });

  describe("validateEvidenceMetadata", () => {
    it("validates and normalizes valid credential metadata", () => {
      const parsed = validateEvidenceMetadata({
        title: "  AWS Certified Developer - Associate ",
        issuer: " Amazon Web Services ",
        skills: ["AWS", "aws", "  Node.js  "],
        issueDate: "2025-08-14",
        expiryDate: "2028-08-14",
        reference: "  AWS-DVA-55821 ",
        issuerScore: " 910/1000 ",
      });

      expect(parsed).toEqual({
        title: "AWS Certified Developer - Associate",
        issuer: "Amazon Web Services",
        skills: ["AWS", "Node.js"],
        issueDate: new Date("2025-08-14T00:00:00.000Z"),
        expiryDate: new Date("2028-08-14T00:00:00.000Z"),
        reference: "AWS-DVA-55821",
        issuerScore: "910/1000",
      });
    });

    it("rejects expiryDate earlier than issueDate", () => {
      expect(() =>
        validateEvidenceMetadata({
          title: "CKA Certificate",
          issuer: "CNCF",
          skills: ["Kubernetes"],
          issueDate: "2026-06-10",
          expiryDate: "2026-06-09",
        }),
      ).toThrowError(VerificationRuleError);
    });
  });
});
