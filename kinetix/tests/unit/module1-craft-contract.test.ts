import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(process.cwd());

function readSrc(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, "src", relativePath), "utf8");
}

const MODULE1_UI_FILES = [
  "app/signin/page.tsx",
  "app/register/page.tsx",
  "app/verify-email/page.tsx",
  "app/recover/page.tsx",
  "app/reset/page.tsx",
  "app/onboarding/page.tsx",
  "app/dashboard/page.tsx",
  "app/profile/page.tsx",
  "components/auth/auth-shell.tsx",
  "components/auth/signin-form.tsx",
  "components/auth/register-form.tsx",
  "components/auth/recover-form.tsx",
  "components/auth/reset-form.tsx",
  "components/auth/resend-confirmation-button.tsx",
  "components/auth/sign-out-button.tsx",
  "components/auth/verify-email-banner.tsx",
  "components/onboarding/onboarding-wizard.tsx",
  "components/workspace/gate-spine-shell.tsx",
  "components/workspace/role-switcher.tsx",
  "components/account/active-sessions-panel.tsx",
  "components/account/email-change-form.tsx",
] as const;

const MODULE1_ROUTE_FILES = [
  "app/signin/page.tsx",
  "app/register/page.tsx",
  "app/verify-email/page.tsx",
  "app/recover/page.tsx",
  "app/reset/page.tsx",
  "app/onboarding/page.tsx",
  "app/dashboard/page.tsx",
  "app/profile/page.tsx",
] as const;

describe("Module 1 Civic Prospectus & Gate Spine craft contract", () => {
  describe("design tokens, typography, and browser surfaces (globals.css)", () => {
    const css = readSrc("app/globals.css");

    it("locks Civic Prospectus palette tokens with midnight-indigo ink and violet hover", () => {
      expect(css.toLowerCase()).toContain("--color-canvas: #f7f7fa");
      expect(css.toLowerCase()).toContain("--color-surface: #ffffff");
      expect(css.toLowerCase()).toContain("--color-rail: #1b1547");
      expect(css.toLowerCase()).toContain("--color-ink: #1b1547");
      expect(css.toLowerCase()).toContain("--color-slate: #4b5165");
      expect(css.toLowerCase()).toContain("--color-rail-muted: #c9c4ee");
      expect(css.toLowerCase()).toContain("--color-accent: #6b5ce7");
      expect(css.toLowerCase()).toContain("--color-accent-hover: #5a4bd6");
      expect(css.toLowerCase()).toContain("--color-accent-soft: #efedfd");
      expect(css.toLowerCase()).toContain("--color-hairline: #e6e7ee");
      expect(css.toLowerCase()).toContain("--color-track: #ecedf3");
    });

    it("loads self-hosted Albert Sans 400 and 500 only and prevents faux-bold weight", () => {
      expect(css).toContain('font-family: "Albert Sans"');
      expect(css).toContain("/fonts/albert-sans-400.woff2");
      expect(css).toContain("/fonts/albert-sans-500.woff2");
      expect(css).not.toMatch(/font-weight:\s*(600|700|800|900)/);
      expect(css).toMatch(/b,\s*\n?strong[\s\S]*font-weight:\s*500/);
      expect(css).toContain("tabular-nums");
    });

    it("provides global WCAG 2.2 AA :focus-visible outline and avoids overflow-x hidden band-aids", () => {
      expect(css).toContain(":focus-visible");
      expect(css).toContain("outline: 2px solid var(--color-accent)");
      expect(css).toContain("outline-offset: 2px");
      expect(css).toContain("prefers-reduced-motion");
      expect(css).not.toMatch(/overflow-x:\s*hidden/i);
      expect(css).not.toMatch(/#000000|#000(?![0-9a-f])/i);
    });
  });

  describe("shared GateSpineShell and /profile unification", () => {
    const shell = readSrc("components/workspace/gate-spine-shell.tsx");
    const profile = readSrc("app/profile/page.tsx");

    it("unifies /profile onto GateSpineShell with activeNav='profile'", () => {
      expect(profile).toContain("GateSpineShell");
      expect(profile).toContain('activeNav="profile"');
      expect(profile).not.toContain('aria-label="Primary navigation"');
    });

    it("exposes profile navigation, skip link, progressbar semantics, and min-w-0 main container in GateSpineShell", () => {
      expect(shell).toContain('href: "/profile"');
      expect(shell).toContain('href="#workspace-main"');
      expect(shell).toContain('id="workspace-main"');
      expect(shell).toContain('role="progressbar"');
      expect(shell).toContain("min-w-0");
      expect(shell).toContain("safe-area-inset-bottom");
    });
  });

  describe("auth shell, WCAG 2.2 AA accessibility, and reflow discipline", () => {
    it("gives every Module 1 route a unique page metadata title (WCAG 2.4.2)", () => {
      const titles = new Set<string>();
      for (const file of MODULE1_ROUTE_FILES) {
        const src = readSrc(file);
        const match = src.match(/title:\s*"([^"]+)"/);
        expect(match, `${file} must export metadata.title`).not.toBeNull();
        if (match) {
          titles.add(match[1]!);
        }
      }
      expect(titles.size).toBe(MODULE1_ROUTE_FILES.length);
    });

    it("never strips keyboard focus outlines with focus:outline-none or uses pure black / unsupported weights", () => {
      for (const file of MODULE1_UI_FILES) {
        const src = readSrc(file);
        expect(src, `${file} must not strip focus outlines`).not.toContain(
          "focus:outline-none",
        );
        expect(src, `${file} must not use font-semibold or font-bold`).not.toMatch(
          /\bfont-(semibold|bold|extrabold)\b/,
        );
        expect(src, `${file} must not use pure black`).not.toMatch(
          /#000000\b|#000\b|text-black\b|bg-black\b/,
        );
        expect(src, `${file} must not copy Direction Contract prose`).not.toMatch(
          /seed:85ec27eabb3cbef3|civic-bureau-prospectus-late-modern|OWN-WORLD:|FIRST VIEWPORT:/,
        );
      }
    });

    it("includes skip-to-content and silk hairline framing in AuthShell", () => {
      const authShell = readSrc("components/auth/auth-shell.tsx");
      expect(authShell).toContain('href="#auth-main"');
      expect(authShell).toContain('id="auth-main"');
      expect(authShell).toContain("#7FD8D0");
    });

    it("exposes aria-pressed on all passphrase show/hide toggles", () => {
      for (const file of [
        "components/auth/signin-form.tsx",
        "components/auth/register-form.tsx",
        "components/auth/reset-form.tsx",
        "components/account/email-change-form.tsx",
      ]) {
        const src = readSrc(file);
        expect(src, `${file} password toggle needs aria-pressed`).toContain(
          "aria-pressed={showPassword}",
        );
      }
    });

    it("stacks active sessions cleanly on phones and keeps semantic table headers on wider viewports", () => {
      const sessions = readSrc("components/account/active-sessions-panel.tsx");
      expect(sessions).toContain("<caption");
      expect(sessions).toContain('scope="col"');
      expect(sessions).toContain("sm:hidden");
      expect(sessions).not.toContain("min-w-[540px]");
    });

    it("omits uppercase tracked kickers above page h1 headings", () => {
      for (const file of [
        "app/dashboard/page.tsx",
        "app/profile/page.tsx",
        "components/onboarding/onboarding-wizard.tsx",
      ]) {
        const src = readSrc(file);
        expect(src, `${file} must not place an uppercase tracked kicker above h1`).not.toMatch(
          /tracking-\[0\.1[24]em\][^>]*uppercase/,
        );
      }
    });
  });
});
