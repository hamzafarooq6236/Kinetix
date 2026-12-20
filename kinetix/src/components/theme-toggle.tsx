"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const MODES = [["system", "System theme", Monitor], ["light", "Light theme", Sun], ["dark", "Dark theme", Moon]] as const;
type Mode = (typeof MODES)[number][0];

/** Cycles system, light and dark. The cookie lets the server render the chosen theme without a flash. */
export function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("system");
  useEffect(() => { const c = document.documentElement.classList; setMode(c.contains("dark") ? "dark" : c.contains("light") ? "light" : "system"); }, []);
  const index = MODES.findIndex(([m]) => m === mode), [, label, Icon] = MODES[index], next = MODES[(index + 1) % 3][0];
  return (
    <button type="button" aria-label={`${label}. Switch to ${next}`} title={label}
      className="grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      onClick={() => {
        const c = document.documentElement.classList;
        c.remove("light", "dark");
        if (next !== "system") c.add(next);
        document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
        setMode(next);
      }}>
      <Icon className="size-[18px]" aria-hidden="true" />
    </button>
  );
}
