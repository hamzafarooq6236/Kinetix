import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Intl.DateTimeFormat throws a TypeError when dateStyle/timeStyle are combined
// with component options such as timeZoneName (Firefox: "can't set option
// timeZoneName when dateStyle is used"). Guard every source file.
function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "generated" ? [] : walk(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

describe("Intl.DateTimeFormat options", () => {
  it("never combine dateStyle/timeStyle with timeZoneName in one options object", () => {
    const offenders: string[] = [];
    for (const file of walk(path.join(process.cwd(), "src"))) {
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/DateTimeFormat\([^)]*?\{([\s\S]*?)\}\)/g)) {
        const opts = m[1];
        if (/(dateStyle|timeStyle)/.test(opts) && /timeZoneName/.test(opts)) {
          offenders.push(path.relative(process.cwd(), file));
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the replacement option set formats with a zone name", () => {
    const text = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Karachi",
      timeZoneName: "short",
    }).format(new Date("2026-12-21T10:00:00Z"));
    expect(text).toMatch(/21 Dec 2026/);
    expect(text).toMatch(/15:00/);
  });
});
