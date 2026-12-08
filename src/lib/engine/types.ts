export type SplitType = "equal" | "exact" | "percent" | "shares";

export type ExpenseCategory =
  | "stay"
  | "food"
  | "transport"
  | "activities"
  | "shopping"
  | "other";

export type TravelMode =
  | "car"
  | "bus"
  | "train"
  | "flight"
  | "bike"
  | "walk";

export type MemberRole = "admin" | "member";

export interface EngineMember {
  id: string;
  displayName: string;
  role: MemberRole;
  joinedOn: string; // YYYY-MM-DD
  leftOn: string | null;
}

export interface EngineExpense {
  id: string;
  title: string;
  amountMinor: number; // integer minor units (e.g. paise)
  category: ExpenseCategory;
  spentOn: string; // YYYY-MM-DD
  paidBy: string; // member id
  splitType: SplitType;
  isFixed: boolean;
  shares: Record<string, number>; // memberId -> integer minor units
}

export interface Transfer {
  from: string;
  to: string;
  amountMinor: number;
}

export interface MemberBalanceSummary {
  memberId: string;
  paidMinor: number;
  consumedMinor: number;
  netMinor: number; // paidMinor - consumedMinor
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amountMinor: number;
  count: number;
  percent: number; // 0..100 rounded to 1 decimal for display
}

export interface DaySpendItem {
  date: string;
  dayNumber: number;
  dayLabel: string;
  amountMinor: number;
  cumulativeMinor: number;
  count: number;
}

export interface TripAnalytics {
  totalSpendMinor: number;
  perPersonAverageMinor: number;
  fixedSpendMinor: number;
  dynamicSpendMinor: number;
  memberBreakdown: MemberBalanceSummary[];
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseSpend: DaySpendItem[];
}
