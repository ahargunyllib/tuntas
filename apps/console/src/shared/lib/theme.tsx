import { createContext, use, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type Theme = "light" | "dark" | "system";

const storageKey = "tuntas-theme";
const darkQuery = "(prefers-color-scheme: dark)";

export const isTheme = (value: unknown): value is Theme =>
  value === "light" || value === "dark" || value === "system";

const readStoredTheme = (): Theme => {
  try {
    const stored = localStorage.getItem(storageKey);

    return isTheme(stored) ? stored : "system";
  } catch {
    return "system";
  }
};

const tryStoreTheme = (theme: Theme): boolean => {
  try {
    localStorage.setItem(storageKey, theme);

    return true;
  } catch {
    return false;
  }
};

const applyTheme = (theme: Theme) => {
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia(darkQuery).matches);

  document.documentElement.classList.toggle("dark", dark);
};

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme);

  useEffect(() => {
    applyTheme(theme);
    const media = window.matchMedia(darkQuery);

    const onChange = () => {
      applyTheme(theme);
    };

    media.addEventListener("change", onChange);

    return () => {
      media.removeEventListener("change", onChange);
    };
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme: (next) => {
        tryStoreTheme(next);
        setThemeState(next);
      },
    }),
    [theme]
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
};

export const useTheme = () => {
  const context = use(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider.");
  }

  return context;
};
