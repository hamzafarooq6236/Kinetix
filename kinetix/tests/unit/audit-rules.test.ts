import { describe, expect, it } from "vitest";
import {
  AUDIT_CSV_HEADERS,
  AuditRuleError,
  formatAuditEventsCsv,
  neutralizeCsvCell,
  validateAuditPurpose,
} from "@/server/rules/audit";

describe("audit rules (Ticket #6 / Module 10)", () => {
  describe("validateAuditPurpose", () => {
    it("rejects empty, whitespace-only, or too-short audit purposes", () => {
      for (const invalid of ["", "   ", "\t\n  ", "abcd", "  ab  ", "a     b"]) {
        expect(() => validateAuditPurpose(invalid)).toThrow(AuditRuleError);
        try {
          validateAuditPurpose(invalid);
        } catch (err) {
          expect(err).toBeInstanceOf(AuditRuleError);
          expect((err as AuditRuleError).code).toBe("INVALID_AUDIT_PURPOSE");
        }
      }
    });

    it("rejects overly long purposes exceeding 500 characters", () => {
      expect(() => validateAuditPurpose("x".repeat(501))).toThrow(AuditRuleError);
    });

    it("accepts and normalizes valid non-empty purposes (>= 5 chars)", () => {
      expect(validateAuditPurpose("audit")).toBe("audit");
      expect(
        validateAuditPurpose("  Investigating   Admin   provisioning #6  "),
      ).toBe("Investigating Admin provisioning #6");
      expect(validateAuditPurpose("x".repeat(500))).toBe("x".repeat(500));
    });
  });

  describe("neutralizeCsvCell", () => {
    it("neutralizes direct formula-leading characters (=, +, -, @, tab, CR) with leading single quote", () => {
      expect(neutralizeCsvCell("=SUM(A1)")).toBe("'=SUM(A1)");
      expect(neutralizeCsvCell("+cmd|' /C calc'!A0")).toBe(
        "'+cmd|' /C calc'!A0",
      );
      expect(neutralizeCsvCell("-1+1")).toBe("'-1+1");
      expect(neutralizeCsvCell("@SUM(1+1)")).toBe("'@SUM(1+1)");
      expect(neutralizeCsvCell("\t=1+1")).toBe("'\t=1+1");
      expect(neutralizeCsvCell("\tplain")).toBe("'\tplain");
      expect(neutralizeCsvCell("\r=1+1")).toBe("\"'\r=1+1\"");
    });

    it("neutralizes leading whitespace before formula characters", () => {
      expect(neutralizeCsvCell("  =SUM(A1)")).toBe("'  =SUM(A1)");
      expect(neutralizeCsvCell(" \t+cmd")).toBe("' \t+cmd");
      expect(neutralizeCsvCell("   -42")).toBe("'   -42");
      expect(neutralizeCsvCell("  @SUM(A1)")).toBe("'  @SUM(A1)");
      expect(neutralizeCsvCell("\n=1+1")).toBe("\"'\n=1+1\"");
    });

    it("applies RFC 4180 quoting and double-quote escaping alongside formula neutralization", () => {
      expect(neutralizeCsvCell("hello, world")).toBe('"hello, world"');
      expect(neutralizeCsvCell('He said "verified"')).toBe(
        '"He said ""verified"""',
      );
      expect(neutralizeCsvCell("line1\nline2")).toBe('"line1\nline2"');
      expect(
        neutralizeCsvCell('=HYPERLINK("https://evil.example","Click")'),
      ).toBe("\"'=HYPERLINK(\"\"https://evil.example\"\",\"\"Click\"\")\"");
      expect(neutralizeCsvCell("=SUM(A1,B1)")).toBe("\"'=SUM(A1,B1)\"");
    });

    it("formats safe plain values, dates, nullish values, and JSON objects cleanly", () => {
      expect(neutralizeCsvCell(null)).toBe("");
      expect(neutralizeCsvCell(undefined)).toBe("");
      expect(neutralizeCsvCell("ADMIN_PROVISIONED")).toBe("ADMIN_PROVISIONED");
      expect(neutralizeCsvCell("Reviewing identity queue #42")).toBe(
        "Reviewing identity queue #42",
      );
      expect(neutralizeCsvCell(new Date("2026-12-21T01:02:03.000Z"))).toBe(
        "2026-12-21T01:02:03.000Z",
      );
      expect(neutralizeCsvCell({ ok: true, count: 2 })).toBe(
        '"{""ok"":true,""count"":2}"',
      );
    });
  });

  describe("formatAuditEventsCsv", () => {
    it("emits deterministic header for an empty event list", () => {
      expect(formatAuditEventsCsv([])).toBe(AUDIT_CSV_HEADERS.join(","));
    });

    it("serializes audit rows deterministically with neutralized formulas and escaped RFC 4180 fields", () => {
      const csv = formatAuditEventsCsv([
        {
          id: "evt_1",
          at: new Date("2026-12-21T02:00:00.000Z"),
          actorId: "adm_1",
          action: "AUDIT_LOG_VIEWED",
          targetType: "AuditLog",
          targetId: "audit_log",
          outcome: "Success",
          reason: '=SUM(A1), "check"',
          detail: { filter: "+cmd" },
        },
        {
          id: "evt_2",
          at: "2026-12-21T01:00:00.000Z",
          actorId: null,
          action: "ADMIN_PROVISIONED",
          targetType: "Account",
          targetId: "adm_1",
          outcome: "Success",
          reason: "  @IMPORTXML\nnext",
          detail: null,
        },
      ]);

      const lines = csv.split("\r\n");
      expect(lines[0]).toBe(
        "id,at,actorId,action,targetType,targetId,outcome,reason,detail",
      );
      expect(lines[1]).toBe(
        'evt_1,2026-12-21T02:00:00.000Z,adm_1,AUDIT_LOG_VIEWED,AuditLog,audit_log,Success,"\'=SUM(A1), ""check""","{""filter"":""+cmd""}"',
      );
      // Row 2 has an embedded newline inside the quoted reason field
      expect(csv).toContain(
        'evt_2,2026-12-21T01:00:00.000Z,,ADMIN_PROVISIONED,Account,adm_1,Success,"\'  @IMPORTXML\nnext",',
      );
    });
  });
});
