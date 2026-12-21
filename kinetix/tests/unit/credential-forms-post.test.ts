import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// A form submitted before hydration falls back to native submission. Without
// method="post" the browser sends a GET, leaking credentials into the URL,
// browser history and server logs.
const CREDENTIAL_FORMS = [
  "components/auth/signin-form.tsx",
  "components/auth/register-form.tsx",
  "components/auth/recover-form.tsx",
  "components/auth/reset-form.tsx",
  "components/account/email-change-form.tsx",
] as const;

describe("credential-bearing forms never fall back to GET", () => {
  it.each(CREDENTIAL_FORMS)("%s declares method=\"post\" on every <form>", (file) => {
    const src = fs.readFileSync(path.join(process.cwd(), "src", file), "utf8");
    const forms = src.match(/<form\b[^>]*>/g) ?? [];
    expect(forms.length).toBeGreaterThan(0);
    for (const tag of forms) expect(tag).toContain('method="post"');
  });
});
