import { computeMemberSummaries } from "./balances";
import type {
  CategoryBreakdownItem,
  DaySpendItem,
  EngineExpense,
  EngineMember,
  ExpenseCategory,
  TripAnalytics,
} from "./types";

const ALL_CATEGORIES: ExpenseCategory[] = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
];

/**
 * Generates deterministic end-of-trip and live analytics:
 * total spend, per-person average, category breakdown, day-wise trend, and paid vs consumed.
 */
export function computeTripAnalytics(
  expenses: EngineExpense[],
  members: EngineMember[],
  startDate: string,
  endDate: string
): TripAnalytics {
  let totalSpendMinor = 0;
  let fixedSpendMinor = 0;
  let dynamicSpendMinor = 0;

  const categoryMap = new Map<ExpenseCategory, { amountMinor: number; count: number }>();
  for (const cat of ALL_CATEGORIES) {
    categoryMap.set(cat, { amountMinor: 0, count: 0 });
  }

  const dayMap = new Map<string, { amountMinor: number; count: number }>();

  for (const exp of expenses) {
    totalSpendMinor += exp.amountMinor;
    if (exp.isFixed) {
      fixedSpendMinor += exp.amountMinor;
    } else {
      dynamicSpendMinor += exp.amountMinor;
    }

    const catEntry = categoryMap.get(exp.category) ?? { amountMinor: 0, count: 0 };
    catEntry.amountMinor += exp.amountMinor;
    catEntry.count += 1;
    categoryMap.set(exp.category, catEntry);

    const dayEntry = dayMap.get(exp.spentOn) ?? { amountMinor: 0, count: 0 };
    dayEntry.amountMinor += exp.amountMinor;
    dayEntry.count += 1;
    dayMap.set(exp.spentOn, dayEntry);
  }

  const memberBreakdown = computeMemberSummaries(
    expenses,
    members.map((m) => m.id)
  );

  const perPersonAverageMinor =
    members.length > 0 ? Math.round(totalSpendMinor / members.length) : 0;

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryMap.entries())
    .filter(([, data]) => data.amountMinor > 0)
    .map(([category, data]) => ({
      category,
      amountMinor: data.amountMinor,
      count: data.count,
      percent:
        totalSpendMinor > 0
          ? Math.round((data.amountMinor / totalSpendMinor) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  const allDates = enumerateDates(startDate, endDate, Array.from(dayMap.keys()));
  let cumulativeMinor = 0;
  const dayWiseSpend: DaySpendItem[] = allDates.map((date, idx) => {
    const entry = dayMap.get(date) ?? { amountMinor: 0, count: 0 };
    cumulativeMinor += entry.amountMinor;
    return {
      date,
      dayNumber: idx + 1,
      dayLabel: `Day ${idx + 1}`,
      amountMinor: entry.amountMinor,
      cumulativeMinor,
      count: entry.count,
    };
  });

  return {
    totalSpendMinor,
    perPersonAverageMinor,
    fixedSpendMinor,
    dynamicSpendMinor,
    memberBreakdown,
    categoryBreakdown,
    dayWiseSpend,
  };
}

function enumerateDates(startDate: string, endDate: string, extraDates: string[]): string[] {
  const dateSet = new Set<string>(extraDates);
  const start = parseDateUTC(startDate);
  const end = parseDateUTC(endDate);

  if (start && end && start <= end) {
    const cursor = new Date(start.getTime());
    let guard = 0;
    while (cursor <= end && guard < 120) {
      dateSet.add(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard += 1;
    }
  }

  return Array.from(dateSet).sort();
}

function parseDateUTC(isoDate: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const dt = new Date(`${isoDate}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}
