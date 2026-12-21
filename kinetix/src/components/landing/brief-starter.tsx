"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, type FormEvent } from "react";
import { BRIEF_DRAFT_KEY, ENTRY_LINKS } from "./landing-content";
import styles from "./landing.module.css";

/**
 * Brief starter. The typed brief is kept in this browser's sessionStorage
 * (never in the URL) and the visitor continues to account creation.
 * The input has no `name`, so even without JavaScript the brief is not
 * submitted; the form simply lands on /register.
 */
export function BriefStarter() {
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const brief = inputRef.current?.value.trim() ?? "";
    try {
      if (brief) sessionStorage.setItem(BRIEF_DRAFT_KEY, brief.slice(0, 2000));
    } catch {
      // Storage can be unavailable (private mode); continuing still works.
    }
    router.push(ENTRY_LINKS.register);
  }

  return (
    <form
      action={ENTRY_LINKS.register}
      method="get"
      onSubmit={onSubmit}
      className={styles.brief}
    >
      <label htmlFor={inputId} className={styles.srOnly}>
        Project brief
      </label>
      <div className={styles.briefField}>
        <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.briefIcon}>
          <path
            d="M3 14.5V17h2.5l8.1-8.1-2.5-2.5L3 14.5Zm12.7-7.4a.9.9 0 0 0 0-1.3l-1.5-1.5a.9.9 0 0 0-1.3 0l-1.1 1.1 2.8 2.8 1.1-1.1Z"
            fill="currentColor"
          />
        </svg>
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          autoComplete="off"
          maxLength={2000}
          aria-describedby={hintId}
          placeholder="Multi-branch pharmacy POS & inventory sync · PKR 480,000 · 8 weeks"
          className={styles.briefInput}
        />
      </div>
      <p id={hintId} className={styles.srOnly}>
        Your brief stays in this browser while you create an account.
      </p>
      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>
          Draft PRD <span aria-hidden="true">→</span>
        </button>
        <a href="#sample-prd" className={styles.secondary}>
          Inspect sample PRD
        </a>
      </div>
    </form>
  );
}
