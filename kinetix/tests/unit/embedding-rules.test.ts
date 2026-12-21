import { describe, expect, it } from "vitest";
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_TASK_TYPES,
  EmbeddingRuleError,
  assertUnitVector,
  buildProfileEmbeddingText,
  computeTextHash,
  dotProduct,
  l2Normalize,
  normalizeEmbeddingText,
  normalizeSkillText,
  planSkillEmbeddings,
  toPgVectorLiteral,
  uniqueNormalizedSkills,
} from "@/server/rules/embedding";

describe("embedding rules (Ticket #17)", () => {
  it("uses gemini-embedding-001's 1536-dim output with a task type for every vector kind", () => {
    expect(EMBEDDING_DIMENSIONS).toBe(1536);
    expect(EMBEDDING_TASK_TYPES.skill).toBe("SEMANTIC_SIMILARITY");
    expect(EMBEDDING_TASK_TYPES.profile).toBeTruthy();
    expect(EMBEDDING_TASK_TYPES.prd).toBeTruthy();
    expect(EMBEDDING_TASK_TYPES.query).toBeTruthy();
  });

  it("normalises text (NFKC, collapsed whitespace, trimmed) and lower-cases skills", () => {
    expect(normalizeEmbeddingText("  Full Stack \n\n Developer  ")).toBe("Full Stack Developer");
    expect(normalizeSkillText("  React.JS  ")).toBe("react.js");
    expect(normalizeSkillText("Ｒｅａｃｔ")).toBe("react");
  });

  it("de-duplicates skills by normalised form and drops blanks while keeping first-seen order", () => {
    expect(uniqueNormalizedSkills(["React", " react ", "", "Node.js", "NODE.JS", "Figma"])).toEqual([
      "react",
      "node.js",
      "figma",
    ]);
  });

  it("hashes the normalised text so cosmetic whitespace changes do not cause a re-embed", () => {
    const a = computeTextHash("Senior  React developer");
    const b = computeTextHash(" Senior React developer\n");
    const c = computeTextHash("Senior Vue developer");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("L2-normalises vectors to unit length and rejects zero, non-finite or wrongly sized vectors", () => {
    const unit = l2Normalize([3, 4]);
    expect(unit[0]).toBeCloseTo(0.6, 10);
    expect(unit[1]).toBeCloseTo(0.8, 10);
    expect(() => l2Normalize([0, 0])).toThrow(EmbeddingRuleError);
    expect(() => l2Normalize([1, Number.NaN])).toThrow(EmbeddingRuleError);

    const v = l2Normalize(Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i % 7) - 3));
    expect(() => assertUnitVector(v)).not.toThrow();
    expect(() => assertUnitVector([1, 0])).toThrow(/1536/);
    expect(() => assertUnitVector(v.map((x) => x * 2))).toThrow(/unit/);
    expect(dotProduct(v, v)).toBeCloseTo(1, 6);
  });

  it("formats a pgvector text literal", () => {
    expect(toPgVectorLiteral([0.5, -0.25, 1])).toBe("[0.5,-0.25,1]");
  });

  it("builds a deterministic holistic profile text that ignores skill order and blank sections", () => {
    const base = {
      headline: "Full-stack developer",
      description: "I build web apps for SMEs.",
      skills: ["React", "Node.js"],
      categories: ["Web Development"],
      certificates: [{ title: "AWS Developer", issuer: "Amazon" }],
    };
    const text = buildProfileEmbeddingText(base);
    expect(text).toContain("Full-stack developer");
    expect(text).toContain("Skills: node.js, react");
    expect(text).toContain("Certificates: AWS Developer (Amazon)");
    expect(buildProfileEmbeddingText({ ...base, skills: ["node.js", "REACT"] })).toBe(text);
    expect(
      buildProfileEmbeddingText({ headline: " ", description: "", skills: [], categories: [], certificates: [] }),
    ).toBe("");
  });

  it("plans only the cache misses for per-skill embeddings", () => {
    const hashes = new Set([computeTextHash("react")]);
    const plan = planSkillEmbeddings(["React", "node.js", "react"], hashes);
    expect(plan.all.map((s) => s.text)).toEqual(["react", "node.js"]);
    expect(plan.missing.map((s) => s.text)).toEqual(["node.js"]);
    expect(plan.missing[0]?.textHash).toBe(computeTextHash("node.js"));
  });
});
