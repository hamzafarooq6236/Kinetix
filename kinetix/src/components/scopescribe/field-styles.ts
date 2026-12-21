/** Shared ScopeScribe form control classes (3:1 control borders, visible focus ring). */
export const FIELD_CLASS =
  "w-full rounded-lg border border-[#8B8EA5] bg-white px-3 py-2 text-sm text-[var(--color-ink)] placeholder:text-[#7A7D93] focus-visible:border-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:bg-[var(--color-canvas)] disabled:text-[var(--color-muted)]";

export const LABEL_CLASS = "block text-[13px] font-medium text-[var(--color-ink)]";

export const HINT_CLASS = "mt-1 text-xs leading-relaxed text-[var(--color-muted)]";

export const PRIMARY_BUTTON_CLASS =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55";

export const SECONDARY_BUTTON_CLASS =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#8B8EA5] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55";
