export const Brand = ({ size = "md", compact }: { size?: "md" | "lg"; compact?: boolean }) => (
  <span className={`flex items-center gap-2 font-semibold tracking-tight ${size === "lg" ? "text-2xl" : "text-lg"}`}>
    <svg viewBox="0 0 24 24" className={size === "lg" ? "size-8" : "size-7"} aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#0b0d12" className="dark:stroke-[#3a4150]" strokeWidth="1" />
      <path d="M8 6v12M17 6l-6.2 6L17 18" fill="none" stroke="#c6f432" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <span className={compact ? "max-sm:sr-only" : undefined}>Kinetix</span>
  </span>
);
