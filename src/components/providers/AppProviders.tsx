"use client";

import React, { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

type ToastVariant = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within AppProviders");
  }
  return ctx;
}

interface ThemeContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5000,
            retry: 1,
          },
        },
      })
  );

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const theme = useSyncExternalStore<"light" | "dark">(
    (onStoreChange) => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = () => onStoreChange();
      window.addEventListener("storage", handler);
      mq.addEventListener("change", handler);
      return () => {
        window.removeEventListener("storage", handler);
        mq.removeEventListener("change", handler);
      };
    },
    () => {
      const saved = window.localStorage.getItem("tripsplit-theme");
      if (saved === "dark" || saved === "light") return saved;
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    },
    () => "light"
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next = theme === "light" ? "dark" : "light";
    window.localStorage.setItem("tripsplit-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
    window.dispatchEvent(new Event("storage"));
  }, [theme]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (item: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...item, id }]);
      setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={{ theme, toggleTheme }}>
        <ToastContext.Provider value={{ toast }}>
          {children}
          <div
            aria-live="polite"
            className="fixed bottom-20 right-4 left-4 sm:left-auto sm:top-20 sm:bottom-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
          >
            {toasts.map((t) => {
              const Icon =
                t.variant === "success"
                  ? CheckCircle2
                  : t.variant === "error" || t.variant === "warning"
                  ? AlertTriangle
                  : Info;
              const styleMap: Record<ToastVariant, string> = {
                success:
                  "border-emerald-500/40 bg-emerald-950/95 text-emerald-50",
                error: "border-rose-500/40 bg-rose-950/95 text-rose-50",
                warning: "border-amber-500/40 bg-amber-950/95 text-amber-50",
                info: "border-indigo-400/40 bg-slate-900/95 text-slate-50",
              };
              return (
                <div
                  key={t.id}
                  className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md transition-all ${styleMap[t.variant]}`}
                >
                  <Icon className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold leading-tight">{t.title}</p>
                    {t.description ? (
                      <p className="mt-1 text-xs opacity-85 leading-snug">
                        {t.description}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    className="rounded-lg p-1 opacity-70 hover:opacity-100"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </ToastContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
