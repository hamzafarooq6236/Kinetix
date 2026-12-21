import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ENTRY_LINKS,
  MATCH_FORMULA,
  MATCH_WEIGHTS,
  PRD_GATE,
  SAMPLE_CANDIDATES,
  SAMPLE_PRD,
  weightedTotal,
} from "@/components/landing/landing-content";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

// Class names are irrelevant to this contract; skip PostCSS in unit tests.
vi.mock("@/components/landing/landing.module.css", () => ({
  default: new Proxy({}, { get: (_target, key) => String(key) }),
}));

const { default: HomePage } = await import("@/app/page");

function renderLanding(): string {
  return renderToStaticMarkup(createElement(HomePage));
}

function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
}

describe("public landing page contract (#23)", () => {
  it("ATC-96 states the exact SRS R14 weights 50/15/15/10/10", () => {
    expect(
      MATCH_WEIGHTS.map((w) => [w.axis, w.percent]),
    ).toEqual([
      ["relevance", 50],
      ["verification", 15],
      ["reputation", 15],
      ["availability", 10],
      ["budgetFit", 10],
    ]);
    expect(MATCH_WEIGHTS.reduce((sum, w) => sum + w.percent, 0)).toBe(100);
    expect(MATCH_FORMULA).toBe(
      "50% Relevance · 15% Verification · 15% Reputation · 10% Availability · 10% Budget Fit",
    );

    const text = textOf(renderLanding());
    expect(text).toContain(MATCH_FORMULA);
    // The comp's placeholder axes must not survive into the shipped page.
    for (const stale of ["Skills 35%", "Experience 25%", "Domain 15%"]) {
      expect(text).not.toContain(stale);
    }
  });

  it("ATC-97 shows sample match totals computed with the R14 formula", () => {
    const text = textOf(renderLanding());
    const totals = SAMPLE_CANDIDATES.map((c) => weightedTotal(c.scores));
    expect(totals).toEqual([94, 89]);
    SAMPLE_CANDIDATES.forEach((c, i) => {
      expect(text).toContain(c.name);
      expect(text).toContain(`${totals[i]}% match`);
    });
    expect(text).toContain("Synthetic profiles");
  });

  it("ATC-98 links visitors to register and sign in", () => {
    const html = renderLanding();
    expect(ENTRY_LINKS).toEqual({ register: "/register", signIn: "/signin" });
    expect(html).toMatch(/<a[^>]*href="\/register"[^>]*>Join Kinetix<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/signin"[^>]*>Sign in<\/a>/);
    expect(html).toMatch(/<form[^>]*action="\/register"/);
  });

  it("ATC-99 keeps the hero, PRD gate and Passport copy honest and labelled", () => {
    const html = renderLanding();
    const text = textOf(html);
    expect(text).toContain("Structured scope.");
    expect(text).toContain("Verified talent.");
    expect(text).toContain(`mandatory ${PRD_GATE.totalItems}-item PRD gate`);
    expect(text).toContain("Illustrative preview");
    expect(text).toContain("illustrative, not a real project");
    expect(text).toContain("A Reputation Passport anyone can check.");

    const milestoneSum = SAMPLE_PRD.milestones.reduce((s, m) => s + m.amountPkr, 0);
    expect(milestoneSum).toBe(SAMPLE_PRD.budgetPkr);
    expect(SAMPLE_PRD.itemsComplete).toBeGreaterThanOrEqual(PRD_GATE.minimumComplete);

    for (const id of ["scoping", "matching", "passport", "sample-prd"]) {
      expect(html).toContain(`id="${id}"`);
    }
    // The decorative ribbon is hidden from assistive technology.
    expect(html).toMatch(/<canvas[^>]*aria-hidden="true"/);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });
});
