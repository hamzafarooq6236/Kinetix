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
          <legend className="mb-2 text-[0.8125rem] font-medium">I am here to</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {([["Client", "Get a project built", "Post a brief, approve the plan and every delivery."], ["Freelancer", "Sell my work", "Offer services, with or without the agents you use."]] as const).map(([role, title, text], i) => (
              <label key={role} className="relative grid cursor-pointer gap-1 rounded-xl border bg-card p-4 transition-colors duration-150 hover:border-input has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground">
                <input type="radio" name="role" value={role} defaultChecked={i === 0} aria-label={role} className="absolute top-4 right-4 size-4 accent-foreground" />
                <span className="text-sm font-semibold">{title}</span><span className="text-xs leading-relaxed text-muted-foreground">{text}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </ActionForm>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Publishing and matching also need a complete profile, a confirmed email and an approved mock identity.</p>
    </>
  );
}
