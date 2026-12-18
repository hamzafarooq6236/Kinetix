import type { Metadata } from "next";
import { register } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { AuthTabs, heading } from "@/components/auth-tabs";
import { Field } from "@/components/kit";

export const metadata: Metadata = { title: "Create account" };

export default function Register() {
  return (
    <>
      <h1 className={heading}>Create your account</h1>
      <p className="mt-2 text-sm text-muted-foreground">Start with one role. You can activate the other later.</p>
      <AuthTabs current="register" />
      <ActionForm action={register} submit="Create marketplace account" pending="Creating account..." full>
        <Field label="Display name" name="displayName" autoComplete="name" maxLength={80} required />
        <Field label="Email address" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={15} maxLength={128} hint="15 to 128 characters. A short sentence works well." required />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-bold">Starting role</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {["Client", "Freelancer"].map((role, i) => (
              <label key={role} className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-md border border-input/60 px-3 text-sm has-checked:border-primary has-checked:bg-secondary">
                <input type="radio" name="role" value={role} defaultChecked={i === 0} className="size-[17px] accent-primary" />{role}
              </label>
            ))}
          </div>
        </fieldset>
      </ActionForm>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Publishing and matching also need a complete profile, a confirmed email and an approved mock identity.</p>
    </>
  );
}
