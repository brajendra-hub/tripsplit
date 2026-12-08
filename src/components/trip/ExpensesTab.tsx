"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Download,
  Lock,
  Pencil,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { formatMoney, fromMinorUnits, type ExpenseCategory } from "@/lib/engine";
import type { ExpenseView, MemberView, TripRecord } from "@/lib/tripService";
import { useToast } from "@/components/providers/AppProviders";
import { CATEGORY_META } from "@/components/shared/constants";
import { CategoryIcon } from "@/components/shared/ModeIcon";

export function ExpensesTab({
  trip,
  expenses,
  members,
  onOpenAdd,
  onOpenEdit,
}: {
  trip: TripRecord;
  expenses: ExpenseView[];
  members: MemberView[];
  onOpenAdd: () => void;
  onOpenEdit: (e: ExpenseView) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [filterCategory, setFilterCategory] = useState<ExpenseCategory | "all">("all");
  const [onlyFixed, setOnlyFixed] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const isClosed = trip.status === "closed";

  const filtered = expenses.filter((e) => {
    if (filterCategory !== "all" && e.category !== filterCategory) return false;
    if (onlyFixed && !e.isFixed) return false;
    return true;
  });

  const totalMinor = expenses.reduce((s, e) => s + e.amountMinor, 0);
  const fixedMinor = expenses
    .filter((e) => e.isFixed)
    .reduce((s, e) => s + e.amountMinor, 0);

  const deleteMutation = useMutation({
    mutationFn: async (expenseId: string) => {
      const res = await fetch(`/api/trips/${trip.id}/expenses/${expenseId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Delete failed");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Expense deleted", variant: "info" });
      queryClient.invalidateQueries({ queryKey: ["trip", trip.id] });
    },
    onError: (err: Error) => {
      toast({ title: "Cannot delete", description: err.message, variant: "error" });
    },
  });

  const exportCsv = () => {
    const header = [
      "Date",
      "Title",
      "Category",
      "Paid By",
      `Amount (${trip.baseCurrency})`,
      "Split Type",
      "Fixed Cost",
      "Shares Breakdown",
    ];
    const rows = expenses.map((e) => {
      const payer = memberMap.get(e.paidBy)?.displayName ?? "Unknown";
      const sharesStr = Object.entries(e.shares)
        .map(
          ([mid, minor]) =>
            `${memberMap.get(mid)?.displayName ?? mid}: ${fromMinorUnits(
              minor,
              trip.baseCurrency
            )}`
        )
        .join("; ");
      return [
        e.spentOn,
        `"${e.title.replace(/"/g, '""')}"`,
        e.category,
        `"${payer}"`,
        fromMinorUnits(e.amountMinor, trip.baseCurrency),
        e.splitType,
        e.isFixed ? "Yes" : "No",
        `"${sharesStr}"`,
      ].join(",");
    });

    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${trip.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-expenses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const budgetPercent =
    trip.plannedBudgetMinor && trip.plannedBudgetMinor > 0
      ? Math.min(100, Math.round((totalMinor / trip.plannedBudgetMinor) * 100))
      : null;

  return (
    <div className="space-y-5">
      {/* Top Spend & Budget Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Group Spend
            </p>
            <p className="mt-0.5 text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatMoney(totalMinor, trip.baseCurrency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Fixed / Pre-booked: {formatMoney(fixedMinor, trip.baseCurrency)} · Dynamic:{" "}
              {formatMoney(totalMinor - fixedMinor, trip.baseCurrency)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {expenses.length > 0 && (
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            )}
            <button
              type="button"
              disabled={isClosed}
              onClick={onOpenAdd}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF8A2A] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-orange-500 disabled:opacity-45 cursor-pointer"
            >
              {isClosed ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}
              {isClosed ? "Trip Closed" : "Add Expense"}
            </button>
          </div>
        </div>

        {budgetPercent !== null && trip.plannedBudgetMinor ? (
          <div className="mt-4">
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Budget vs Actual
              </span>
              <span className="tabular-nums font-bold">
                {budgetPercent}% of {formatMoney(trip.plannedBudgetMinor, trip.baseCurrency)}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  totalMinor > trip.plannedBudgetMinor ? "bg-rose-500" : "bg-emerald-500"
                }`}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterCategory("all")}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            filterCategory === "all"
              ? "bg-[#1A0F6B] text-white"
              : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
          }`}
        >
          All ({expenses.length})
        </button>
        {(Object.entries(CATEGORY_META) as [ExpenseCategory, (typeof CATEGORY_META)["food"]][]).map(
          ([cat, meta]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                filterCategory === cat
                  ? "bg-[#1A0F6B] text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {meta.label}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => setOnlyFixed((v) => !v)}
          className={`ml-auto rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer border ${
            onlyFixed
              ? "border-[#FF8A2A] bg-orange-500/15 text-orange-700 dark:text-orange-300"
              : "border-slate-200 dark:border-slate-800 text-slate-500"
          }`}
        >
          Fixed Costs Only
        </button>
      </div>

      {/* Expense List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/50 p-10 text-center">
          <Receipt className="h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">
            No expenses recorded yet
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-xs">
            Add hotel bookings, meals, or cab rides. TripSplit automatically respects late-joiner and early-leaver dates.
          </p>
          {!isClosed && (
            <button
              type="button"
              onClick={onOpenAdd}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#FF8A2A] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add First Expense
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((exp) => {
            const payer = memberMap.get(exp.paidBy);
            const catMeta = CATEGORY_META[exp.category] ?? CATEGORY_META.other;
            const participantCount = Object.keys(exp.shares).length;
            const isExpanded = expandedId === exp.id;

            return (
              <div
                key={exp.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${catMeta.badge}`}
                    >
                      <CategoryIcon category={exp.category} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-white truncate">
                          {exp.title}
                        </h3>
                        {exp.isFixed && (
                          <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                            Fixed
                          </span>
                        )}
                        {exp.forcedMemberIds.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            <ShieldAlert className="h-3 w-3" />
                            Override
                          </span>
                        )}
                        {exp.origCurrency && exp.origAmountMinor && (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-mono">
                            {formatMoney(exp.origAmountMinor, exp.origCurrency)} @ {exp.fxRate}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Paid by{" "}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {payer?.displayName ?? "Unknown"}
                        </span>{" "}
                        · {exp.spentOn} · Split ({exp.splitType}) among {participantCount}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(exp.amountMinor, trip.baseCurrency)}
                    </p>
                    <div className="mt-1 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : exp.id)
                        }
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label="Toggle split details"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      {!isClosed && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenEdit(exp)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            aria-label={`Edit ${exp.title}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMutation.mutate(exp.id)}
                            className="rounded-lg p-1 text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            aria-label={`Delete ${exp.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.entries(exp.shares).map(([mid, shareMinor]) => {
                      const m = memberMap.get(mid);
                      const isForced = exp.forcedMemberIds.includes(mid);
                      return (
                        <div
                          key={mid}
                          className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium">
                            {m?.displayName ?? "Member"}
                            {mid === exp.paidBy ? " (Paid)" : ""}
                            {isForced ? " *" : ""}
                          </span>
                          <span className="font-bold tabular-nums">
                            {formatMoney(shareMinor, trip.baseCurrency)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
