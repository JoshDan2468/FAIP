import * as React from "react";

export type AppearancePreference = "light" | "dark" | "system";
type AppearanceContextValue = {
  preference: AppearancePreference;
  resolved: "light" | "dark";
  setPreference: (preference: AppearancePreference) => void;
};

const STORAGE_KEY = "faip-appearance";
const AppearanceContext = React.createContext<AppearanceContextValue | null>(null);

function readPreference(): AppearancePreference {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" || stored === "system" ? stored : "light";
  } catch {
    return "system";
  }
}

function systemTheme(): "light" | "dark" {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(preference: AppearancePreference) {
  const resolved = preference === "system" ? systemTheme() : preference;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset["appearance"] = preference;
  root.style.colorScheme = resolved;
  return resolved;
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = React.useState<AppearancePreference>(readPreference);
  const [resolved, setResolved] = React.useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const initial = readPreference();
    return initial === "dark" ? "dark" : initial === "system" ? systemTheme() : "light";
  });

  React.useEffect(() => {
    setResolved(applyTheme(preference));
    if (preference !== "system") return;
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    const update = () => setResolved(applyTheme("system"));
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [preference]);

  const setPreference = React.useCallback((next: AppearancePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The preference still applies for this session when storage is unavailable.
    }
    setResolved(applyTheme(next));
  }, []);

  const value = React.useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- expose the matching context hook beside its provider
export function useAppearance() {
  const context = React.useContext(AppearanceContext);
  if (!context) throw new Error("useAppearance must be used within AppearanceProvider");
  return context;
}
