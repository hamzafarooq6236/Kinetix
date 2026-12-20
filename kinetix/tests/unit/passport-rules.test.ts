import { describe, expect, it } from "vitest";
import {
  CERT_POINTS,
  MAX_SCORED_CERTS,
  NEUTRAL_REPUTATION,
  PROJECT_POINTS,
  canStartSecondRole,
  computeBadgeTier,
  computeCompetencySummary,
  getAvailableActiveRoles,
} from "@/server/rules/passport";

describe("passport competency, badge & role rules (R01/R03/R05/R06)", () => {
  const fixedNow = new Date("2026-12-21T10:00:00.000Z");

  it("exports exact SRS competency and reputation constants", () => {
    expect(PROJECT_POINTS).toBe(10);
    expect(CERT_POINTS).toBe(5);
    expect(MAX_SCORED_CERTS).toBe(4);
    expect(NEUTRAL_REPUTATION).toBe(50);
  });

  it("computes neutral default reputation 50 and zero points for a new Freelancer", () => {
    const summary = computeCompetencySummary({
      completedProjects: 0,
      approvedCertificates: [],
      now: fixedNow,
    });

    expect(summary).toEqual({
      completedProjects: 0,
      projectPoints: 0,
      qaBonusPoints: 0,
      certificatePoints: 0,
      totalPoints: 0,
      distinctApprovedCertificateCount: 0,
      scoredCertificateCount: 0,
      badgeTier: "None",
      reputationScore: 50,
      reputationIsDefault: true,
    });
  });

  it("never unlocks any badge tier from certificates alone when completedProjects === 0", () => {
    const summary = computeCompetencySummary({
      completedProjects: 0,
      approvedCertificates: [
        { id: "c1", title: "AWS Solutions Architect", issuer: "AWS", status: "Approved" },
        { id: "c2", title: "Kubernetes Administrator", issuer: "CNCF", status: "Approved" },
        { id: "c3", title: "PostgreSQL Professional", issuer: "EDB", status: "Approved" },
        { id: "c4", title: "TypeScript Systems", issuer: "OpenJS", status: "Approved" },
      ],
      now: fixedNow,
    });

    expect(summary.projectPoints).toBe(0);
    expect(summary.certificatePoints).toBe(20);
    expect(summary.scoredCertificateCount).toBe(4);
    expect(summary.totalPoints).toBe(20);
    expect(summary.badgeTier).toBe("None");
  });

  it("caps scored certificates at 4 (20 points max) even when more distinct approved certificates exist", () => {
    const certs = Array.from({ length: 6 }, (_, idx) => ({
      id: `cert-${idx + 1}`,
      title: `Certificate ${idx + 1}`,
      issuer: `Issuer ${idx + 1}`,
      status: "Approved" as const,
      expiryDate: "2028-01-01",
    }));

    const summary = computeCompetencySummary({
      completedProjects: 1,
      approvedCertificates: certs,
      now: fixedNow,
    });

    expect(summary.distinctApprovedCertificateCount).toBe(6);
    expect(summary.scoredCertificateCount).toBe(4);
    expect(summary.certificatePoints).toBe(20);
    expect(summary.projectPoints).toBe(10);
    expect(summary.totalPoints).toBe(30);
    expect(summary.badgeTier).toBe("Bronze");
  });

  it("deduplicates approved certificates by normalized title + issuer and by id", () => {
    const summary = computeCompetencySummary({
      completedProjects: 1,
      approvedCertificates: [
        {
          id: "c1",
          title: "AWS Solutions Architect",
          issuer: "Amazon Web Services",
          status: "Approved",
        },
        {
          id: "c2",
          title: "  aws   solutions architect ",
          issuer: "amazon web services",
          status: "Approved",
        },
        {
          id: "c1",
          title: "Different Title Same Id",
          issuer: "Other Org",
          status: "Approved",
        },
        {
          id: "c3",
          title: "AWS Solutions Architect",
          issuer: "Cloud Academy",
          status: "Approved",
        },
      ],
      now: fixedNow,
    });

    expect(summary.distinctApprovedCertificateCount).toBe(2);
    expect(summary.scoredCertificateCount).toBe(2);
    expect(summary.certificatePoints).toBe(10);
    expect(summary.totalPoints).toBe(20);
  });

  it("excludes expired and non-approved certificates from scoring", () => {
    const summary = computeCompetencySummary({
      completedProjects: 1,
      approvedCertificates: [
        {
          id: "valid-no-expiry",
          title: "PostgreSQL Internals",
          issuer: "PGConf",
          status: "Approved",
          expiryDate: null,
        },
        {
          id: "valid-today-utc",
          title: "Security Engineering",
          issuer: "OWASP",
          status: "Approved",
          expiryDate: "2026-12-21",
        },
        {
          id: "expired-yesterday",
          title: "Expired Cloud Cert",
          issuer: "Cloud Corp",
          status: "Approved",
          expiryDate: "2026-12-20",
        },
        {
          id: "pending-cert",
          title: "Pending Cert",
          issuer: "Institute A",
          status: "Pending",
          expiryDate: "2029-01-01",
        },
        {
          id: "rejected-cert",
          title: "Rejected Cert",
          issuer: "Institute B",
          status: "Rejected",
        },
        {
          id: "revoked-cert",
          title: "Revoked Cert",
          issuer: "Institute C",
          status: "Revoked",
        },
        {
          id: "expired-status-cert",
          title: "Already Marked Expired",
          issuer: "Institute D",
          status: "Expired",
        },
      ],
      now: fixedNow,
    });

    expect(summary.distinctApprovedCertificateCount).toBe(2);
    expect(summary.scoredCertificateCount).toBe(2);
    expect(summary.certificatePoints).toBe(10);
    expect(summary.totalPoints).toBe(20);
  });

  it("enforces exact Bronze, Silver, Gold, and Platinum badge tier thresholds", () => {
    expect(computeBadgeTier(0, 180)).toBe("None");
    expect(computeBadgeTier(1, 9)).toBe("None");
    expect(computeBadgeTier(1, 10)).toBe("Bronze");
    expect(computeBadgeTier(2, 45)).toBe("Bronze");
    expect(computeBadgeTier(3, 44)).toBe("Bronze");
    expect(computeBadgeTier(3, 45)).toBe("Silver");
    expect(computeBadgeTier(4, 90)).toBe("Silver");
    expect(computeBadgeTier(5, 89)).toBe("Silver");
    expect(computeBadgeTier(5, 90)).toBe("Gold");
    expect(computeBadgeTier(9, 180)).toBe("Gold");
    expect(computeBadgeTier(10, 179)).toBe("Gold");
    expect(computeBadgeTier(10, 180)).toBe("Platinum");

    const goldSummary = computeCompetencySummary({
      completedProjects: 5,
      qaBonusPoints: 20,
      approvedCertificates: [
        { id: "a", title: "Cert A", issuer: "Org A" },
        { id: "b", title: "Cert B", issuer: "Org B" },
        { id: "c", title: "Cert C", issuer: "Org C" },
        { id: "d", title: "Cert D", issuer: "Org D" },
      ],
      now: fixedNow,
    });
    expect(goldSummary.totalPoints).toBe(90);
    expect(goldSummary.badgeTier).toBe("Gold");

    const platinumSummary = computeCompetencySummary({
      completedProjects: 10,
      qaBonusPoints: 60,
      approvedCertificates: [
        { id: "a", title: "Cert A", issuer: "Org A" },
        { id: "b", title: "Cert B", issuer: "Org B" },
        { id: "c", title: "Cert C", issuer: "Org C" },
        { id: "d", title: "Cert D", issuer: "Org D" },
      ],
      now: fixedNow,
    });
    expect(platinumSummary.totalPoints).toBe(180);
    expect(platinumSummary.badgeTier).toBe("Platinum");
  });

  it("returns strictly Active marketplace roles and always empty for Admins or Suspended accounts", () => {
    expect(
      getAvailableActiveRoles(
        { isAdmin: true, status: "Active" },
        { status: "Active" },
        { status: "Active" },
      ),
    ).toEqual([]);

    expect(
      getAvailableActiveRoles(
        { isAdmin: false, status: "Suspended" },
        { status: "Active" },
        { status: "Active" },
      ),
    ).toEqual([]);

    expect(
      getAvailableActiveRoles(
        { isAdmin: false, status: "Active" },
        { status: "Incomplete" },
        null,
      ),
    ).toEqual([]);

    expect(
      getAvailableActiveRoles(
        { isAdmin: false, status: "Active" },
        { status: "Active" },
        { status: "Incomplete" },
      ),
    ).toEqual(["Client"]);

    expect(
      getAvailableActiveRoles(
        { isAdmin: false, status: "Active" },
        { status: "Incomplete" },
        { status: "Active" },
      ),
    ).toEqual(["Freelancer"]);

    expect(
      getAvailableActiveRoles(
        { isAdmin: false, status: "Active" },
        { status: "Active" },
        { status: "Active" },
      ),
    ).toEqual(["Client", "Freelancer"]);
  });

  it("allows only active non-admin accounts to start Client or Freelancer second roles", () => {
    expect(
      canStartSecondRole({ isAdmin: true, status: "Active" }, "Client"),
    ).toBe(false);
    expect(
      canStartSecondRole({ isAdmin: true, status: "Active" }, "Freelancer"),
    ).toBe(false);
    expect(
      canStartSecondRole({ isAdmin: false, status: "Suspended" }, "Freelancer"),
    ).toBe(false);
    expect(
      canStartSecondRole({ isAdmin: false, status: "Active" }, "Admin"),
    ).toBe(false);
    expect(
      canStartSecondRole({ isAdmin: false, status: "Active" }, "Client"),
    ).toBe(true);
    expect(
      canStartSecondRole({ isAdmin: false, status: "Active" }, "Freelancer"),
    ).toBe(true);
  });
});
