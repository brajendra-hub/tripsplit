"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check, Lock, ShieldAlert, X } from "lucide-react";
import {
  convertCurrencyToBaseMinor,
  formatMoney,
  fromMinorUnits,
  isEligible,
  splitEqual,
  splitPercent,
  splitShares,
  toMinorUnits,
  type ExpenseCategory,
  type SplitType,
} from "@/lib/engine";
import type { ExpenseView, MemberView } from "@/lib/tripService";
import { useToast } from "@/components/providers/AppProviders";
import { CATEGORY_META, CURRENCIES } from "@/components/shared/constants";
import { CategoryIcon } from "@/components/shared/ModeIcon";

interface ExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  tripId: string;
  baseCurrency: string;
  tripStartDate: string;
  tripEndDate: string;
  members: MemberView[];
  currentMember: MemberView | null;
  editingExpense: ExpenseView | null;
}

export function ExpenseSheet({
  open,
  onClose,
  tripId,
  baseCurrency,
  tripStartDate,
  members,
  currentMember,
  editingExpense,
}: ExpenseSheetProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const isAdmin = currentMember?.role === "admin";
  const defaultDate = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return today < tripStartDate ? tripStartDate : today;
  }, [tripStartDate]);

  const [clientUuid, setClientUuid] = useState<string>(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [spentOn, setSpentOn] = useState(defaultDate);
  const [paidBy, setPaidBy] = useState(currentMember?.id ?? members[0]?.id ?? "");
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [isFixed, setIsFixed] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exactMajor, setExactMajor] = useState<Record<string, string>>({});
  const [percents, setPercents] = useState<Record<string, string>>({});
  const [weights, setWeights] = useState<Record<string, string>>({});

  // Multi-currency optional fields
  const [useForeignCurrency, setUseForeignCurrency] = useState(false);
  const [origCurrency, setOrigCurrency] = useState("USD");
  const [fxRateStr, setFxRateStr] = useState("84.5");

  // Initialize state when opened or switching between create/edit
  useEffect(() => {
    if (!open) return;

    if (editingExpense) {
      setClientUuid(editingExpense.id);
      setTitle(editingExpense.title);
      setAmountStr(
        String(fromMinorUnits(editingExpense.amountMinor, baseCurrency))
      );
      setCategory(editingExpense.category);
      setSpentOn(editingExpense.spentOn);
      setPaidBy(editingExpense.paidBy);
      setSplitType(editingExpense.splitType);
      setIsFixed(editingExpense.isFixed);
      const ids = Object.keys(editingExpense.shares);
      setSelectedIds(ids);

      const exMap: Record<string, string> = {};
      for (const [id, minor] of Object.entries(editingExpense.shares)) {
        exMap[id] = String(fromMinorUnits(minor, baseCurrency));
      }
      setExactMajor(exMap);

      const pctMap: Record<string, string> = {};
      const wMap: Record<string, string> = {};
      if (editingExpense.splitType === "percent" && editingExpense.splitMeta) {
        for (const [id, v] of Object.entries(editingExpense.splitMeta)) {
          pctMap[id] = String(v);
        }
      }
      if (editingExpense.splitType === "shares" && editingExpense.splitMeta) {
        for (const [id, v] of Object.entries(editingExpense.splitMeta)) {
          wMap[id] = String(v);
        }
      }
      setPercents(pctMap);
      setWeights(wMap);
      setUseForeignCurrency(Boolean(editingExpense.origCurrency));
      if (editingExpense.origCurrency) {
        setOrigCurrency(editingExpense.origCurrency);
        setFxRateStr(String(editingExpense.fxRate));
      }
    } else {
      setClientUuid(crypto.randomUUID());
      setTitle("");
      setAmountStr("");
      setCategory("food");
      setSpentOn(defaultDate);
      setPaidBy(currentMember?.id ?? members[0]?.id ?? "");
      setSplitType("equal");
      setIsFixed(false);
      setUseForeignCurrency(false);

      const eligibleIds = members
        .filter((m) => isEligible(m, defaultDate))
        .map((m) => m.id);
      setSelectedIds(
        eligibleIds.length > 0 ? eligibleIds : members.map((m) => m.id)
      );
      setExactMajor({});
      setPercents({});
      setWeights({});
    }
  }, [open, editingExpense, baseCurrency, currentMember?.id, defaultDate, members]);

  // Auto-update eligible participants when date changes in "Add" mode
  const handleDateChange = (nextDate: string) => {
    setSpentOn(nextDate);
    if (!editingExpense && !isFixed) {
      const eligibleIds = members
        .filter((m) => isEligible(m, nextDate))
        .map((m) => m.id);
      setSelectedIds(eligibleIds);
    }
  };

  const amountMajorNum = Number.parseFloat(amountStr) || 0;
  const fxRateNum = Number.parseFloat(fxRateStr) || 1;
  const effectiveTotalMinor = useMemo(() => {
    if (amountMajorNum <= 0) return 0;
    try {
      if (useForeignCurrency && origCurrency !== baseCurrency) {
        const origMinor = toMinorUnits(amountMajorNum, origCurrency);
        return convertCurrencyToBaseMinor(
          origMinor,
          fxRateNum,
          origCurrency,
          baseCurrency
        );
      }
      return toMinorUnits(amountMajorNum, baseCurrency);
    } catch {
      return 0;
    }
  }, [amountMajorNum, useForeignCurrency, origCurrency, baseCurrency, fxRateNum]);

  const previewShares = useMemo(() => {
    if (effectiveTotalMinor <= 0 || selectedIds.length === 0) return {};
    try {
      if (splitType === "equal") {
        return splitEqual(effectiveTotalMinor, selectedIds, clientUuid);
      }
      if (splitType === "exact") {
        const out: Record<string, number> = {};
        for (const id of selectedIds) {
          out[id] = toMinorUnits(Number.parseFloat(exactMajor[id] || "0") || 0, baseCurrency);
        }
        return out;
      }
      if (splitType === "percent") {
        const p: Record<string, number> = {};
        for (const id of selectedIds) {
          p[id] = Number.parseFloat(percents[id] || "0") || 0;
        }
        return splitPercent(effectiveTotalMinor, p, clientUuid);
      }
      const w: Record<string, number> = {};
      for (const id of selectedIds) {
        w[id] = Number.parseFloat(weights[id] || "1") || 0;
      }
      return splitShares(effectiveTotalMinor, w, clientUuid);
    } catch {
      return {};
    }
  }, [
    effectiveTotalMinor,
    selectedIds,
    splitType,
    clientUuid,
    exactMajor,
    baseCurrency,
    percents,
    weights,
  ]);

  const exactAssignedMinor = useMemo(() => {
    return selectedIds.reduce((sum, id) => {
      const val = Number.parseFloat(exactMajor[id] || "0") || 0;
      return sum + toMinorUnits(val, baseCurrency);
    }, 0);
  }, [selectedIds, exactMajor, baseCurrency]);

  const exactRemainingMinor = effectiveTotalMinor - exactAssignedMinor;

  const percentAssigned = useMemo(() => {
    return selectedIds.reduce(
      (sum, id) => sum + (Number.parseFloat(percents[id] || "0") || 0),
      0
    );
  }, [selectedIds, percents]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const exactAllocationsMajor: Record<string, number> = {};
      const percentAllocations: Record<string, number> = {};
      const shareWeights: Record<string, number> = {};

      for (const id of selectedIds) {
        exactAllocationsMajor[id] = Number.parseFloat(exactMajor[id] || "0") || 0;
        percentAllocations[id] = Number.parseFloat(percents[id] || "0") || 0;
        shareWeights[id] = Number.parseFloat(weights[id] || "1") || 1;
      }

      const payload = {
        id: clientUuid,
        version: editingExpense?.version,
        title: title.trim() || CATEGORY_META[category].label,
        amountMajor: amountMajorNum,
        category,
        spentOn,
        paidBy,
        splitType,
        participantIds: selectedIds,
        exactAllocationsMajor,
        percentAllocations,
        shareWeights,
        isFixed,
        allowForceInclude: isAdmin || isFixed,
        origCurrency: useForeignCurrency ? origCurrency : undefined,
        fxRate: useForeignCurrency ? fxRateNum : undefined,
      };

      const url = editingExpense
        ? `/api/trips/${tripId}/expenses/${editingExpense.id}`
        : `/api/trips/${tripId}/expenses`;
      const method = editingExpense ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.status === 409) {
        queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
        throw new Error(data.message || "Expense updated concurrently");
      }
      if (!res.ok) throw new Error(data.message || "Failed to save expense");
      return data;
    },
    onSuccess: () => {
      toast({
        title: editingExpense ? "Expense updated" : "Expense added!",
        variant: "success",
      });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      onClose();
    },
    onError: (err: Error) => {
      toast({
        title: "Couldn't save expense",
        description: err.message,
        variant: "error",
      });
    },
  });

  if (!open) return null;

  const toggleParticipant = (member: MemberView) => {
    const eligible = isEligible(member, spentOn);
    if (!eligible && !isAdmin && !isFixed) {
      toast({
        title: "Late joiner / Early leaver rule",
        description: `${member.displayName} wasn't active on ${spentOn}. Only Trip Admin or Fixed Advance Costs can include them.`,
        variant: "warning",
      });
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(member.id)
        ? prev.filter((id) => id !== member.id)
        : [...prev, member.id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full sm:max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {editingExpense ? "Edit Expense" : "Quick Add Expense"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          {/* Step 1: Big Amount Input */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Amount ({useForeignCurrency ? origCurrency : baseCurrency})
              </span>
              {!editingExpense && (
                <button
                  type="button"
                  onClick={() => setUseForeignCurrency((v) => !v)}
                  className="text-[11px] font-semibold text-[#1A0F6B] dark:text-[#FF8A2A] hover:underline cursor-pointer"
                >
                  {useForeignCurrency ? `Use ${baseCurrency}` : "Foreign Currency?"}
                </button>
              )}
            </div>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              autoFocus
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0"
              className="w-full bg-transparent text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white focus:outline-none"
            />

            {useForeignCurrency && (
              <div className="mt-3 grid grid-cols-2 gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
                <select
                  value={origCurrency}
                  onChange={(e) => setOrigCurrency(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
                >
                  {CURRENCIES.filter((c) => c !== baseCurrency).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">FX:</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={fxRateStr}
                    onChange={(e) => setFxRateStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                {effectiveTotalMinor > 0 && (
                  <p className="col-span-2 text-[11px] text-slate-500">
                    Converted & frozen at {formatMoney(effectiveTotalMinor, baseCurrency)}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Category Chips */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.entries(CATEGORY_META) as [ExpenseCategory, (typeof CATEGORY_META)["food"]][]).map(
                ([cat, meta]) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "border-[#FF8A2A] bg-orange-500/12 text-orange-700 dark:text-orange-300"
                          : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <CategoryIcon category={cat} className="h-3.5 w-3.5" />
                      {meta.label}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Title + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                What was it for?
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Jaipur Dinner"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Expense Date
              </label>
              <input
                type="date"
                required
                value={spentOn}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Fixed Cost Toggle */}
          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
            <input
              type="checkbox"
              checked={isFixed}
              onChange={(e) => setIsFixed(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#1A0F6B]"
            />
            <div className="text-xs">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Pre-booked / Fixed advance cost
              </p>
              <p className="text-slate-500">
                For advance hotel bookings, cabs, or tickets with an explicit participant list.
              </p>
            </div>
          </label>

          {/* Paid By */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Paid By
            </label>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaidBy(m.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    paidBy === m.id
                      ? "border-[#1A0F6B] bg-[#1A0F6B] text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {m.displayName}
                  {m.id === currentMember?.id ? " (You)" : ""}
                </button>
              ))}
            </div>
          </div>

          {/* Split Type Tabs */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Split Method & Participants
              </label>
              {splitType === "exact" && effectiveTotalMinor > 0 && (
                <span
                  className={`text-xs font-bold tabular-nums ${
                    exactRemainingMinor === 0
                      ? "text-emerald-600"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {exactRemainingMinor === 0
                    ? "Exact total matched!"
                    : `${formatMoney(exactRemainingMinor, baseCurrency)} left to assign`}
                </span>
              )}
              {splitType === "percent" && (
                <span
                  className={`text-xs font-bold tabular-nums ${
                    Math.abs(percentAssigned - 100) <= 0.01
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                >
                  {(100 - percentAssigned).toFixed(1)}% left
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-3">
              {(["equal", "exact", "percent", "shares"] as SplitType[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSplitType(st)}
                  className={`rounded-lg py-1.5 text-xs font-bold capitalize cursor-pointer transition-colors ${
                    splitType === st
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {members.map((m) => {
                const eligible = isEligible(m, spentOn);
                const selected = selectedIds.includes(m.id);
                const forced = selected && !eligible;
                const lockedOut = !eligible && !isAdmin && !isFixed;
                const shareMinor = previewShares[m.id] ?? 0;

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                      selected
                        ? "border-[#FF8A2A]/60 bg-orange-500/5"
                        : "border-slate-200 dark:border-slate-800 opacity-75"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleParticipant(m)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          selected
                            ? "border-[#FF8A2A] bg-[#FF8A2A] text-white"
                            : "border-slate-300 dark:border-slate-600"
                        }`}
                      >
                        {lockedOut ? (
                          <Lock className="h-3 w-3 text-slate-400" />
                        ) : selected ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : null}
                      </span>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {m.displayName}
                        </p>
                        {!eligible && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                            <ShieldAlert className="h-3 w-3 shrink-0" />
                            {spentOn < m.joinedOn
                              ? `Joined later (${m.joinedOn})`
                              : `Left early (${m.leftOn})`}
                            {forced
                              ? isFixed
                                ? " · Fixed inclusion"
                                : " · Admin override"
                              : isAdmin
                              ? " · Tap to force-include"
                              : ""}
                          </p>
                        )}
                      </div>
                    </button>

                    {selected && splitType === "equal" && (
                      <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        {formatMoney(shareMinor, baseCurrency)}
                      </span>
                    )}

                    {selected && splitType === "exact" && (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={exactMajor[m.id] ?? ""}
                        onChange={(e) =>
                          setExactMajor({ ...exactMajor, [m.id]: e.target.value })
                        }
                        placeholder="0"
                        className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-right text-xs font-bold tabular-nums"
                      />
                    )}

                    {selected && splitType === "percent" && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={percents[m.id] ?? ""}
                          onChange={(e) =>
                            setPercents({ ...percents, [m.id]: e.target.value })
                          }
                          placeholder="0"
                          className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-right text-xs font-bold tabular-nums"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                    )}

                    {selected && splitType === "shares" && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={weights[m.id] ?? "1"}
                          onChange={(e) =>
                            setWeights({ ...weights, [m.id]: e.target.value })
                          }
                          className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-right text-xs font-bold tabular-nums"
                        />
                        <span className="text-[11px] text-slate-500">
                          × ({formatMoney(shareMinor, baseCurrency)})
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {selectedIds.length === 0 && (
            <p className="flex items-center gap-1.5 text-xs text-rose-500">
              <AlertCircle className="h-4 w-4" />
              Select at least one participant.
            </p>
          )}

          <button
            type="submit"
            disabled={saveMutation.isPending || selectedIds.length === 0}
            className="w-full rounded-2xl bg-[#1A0F6B] py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#271894] disabled:opacity-50 cursor-pointer"
          >
            {saveMutation.isPending
              ? "Saving..."
              : editingExpense
              ? "Save Expense Changes"
              : "Save Expense"}
          </button>
        </form>
      </div>
    </div>
  );
}
