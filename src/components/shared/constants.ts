import type { ExpenseCategory, TravelMode } from "@/lib/engine";

export const TRAVEL_MODE_META: Record<
  TravelMode,
  { label: string; shortLabel: string; color: string; bg: string }
> = {
  car: {
    label: "Car / Cab",
    shortLabel: "Cab",
    color: "#2563EB",
    bg: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
  },
  train: {
    label: "Train",
    shortLabel: "Train",
    color: "#7C3AED",
    bg: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
  },
  bus: {
    label: "Bus",
    shortLabel: "Bus",
    color: "#EA580C",
    bg: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
  },
  flight: {
    label: "Flight",
    shortLabel: "Flight",
    color: "#0284C7",
    bg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
  },
  bike: {
    label: "Bike / Scooter",
    shortLabel: "Bike",
    color: "#059669",
    bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  },
  walk: {
    label: "Walking",
    shortLabel: "Walk",
    color: "#64748B",
    bg: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
  },
};

export const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; color: string; badge: string }
> = {
  stay: {
    label: "Stay",
    color: "#6366F1",
    badge: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
  },
  food: {
    label: "Food",
    color: "#FF8A2A",
    badge: "bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/20",
  },
  transport: {
    label: "Transport",
    color: "#0284C7",
    badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/20",
  },
  activities: {
    label: "Activities",
    color: "#10B981",
    badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  shopping: {
    label: "Shopping",
    color: "#EC4899",
    badge: "bg-pink-500/12 text-pink-700 dark:text-pink-300 border-pink-500/20",
  },
  other: {
    label: "Other",
    color: "#64748B",
    badge: "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/20",
  },
};

export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "THB", "JPY"];
