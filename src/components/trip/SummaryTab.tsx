"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  FileDown,
  Lock,
  LockOpen,
  MessageCircle,
  QrCode,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { formatMoney, fromMinorUnits, type Transfer, type TripAnalytics } from "@/lib/engine";
import type {
  MemberView,
  SettlementPaymentView,
  TripRecord,
  TripSnapshot,
} from "@/lib/tripService";
import { downloadSettledTripPdf } from "@/lib/tripPdf";
import { useToast, useTheme } from "@/components/providers/AppProviders";
import { CATEGORY_META } from "@/components/shared/constants";

export function SummaryTab({
  snapshot,
  trip,
  members,
  currentMember,
  analytics,
  rawDebts,
  settlement,
}: {
  snapshot: TripSnapshot;
  trip: TripRecord;
  members: MemberView[];
  currentMember: MemberView | null;
  analytics: TripAnalytics;
  rawDebts: Transfer[];
  settlement: SettlementPaymentView[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { theme } = useTheme();
  const queryClient = useQueryClient();

  const tooltipContentStyle = {
    backgroundColor: theme === "dark" ? "#0f172a" : "#ffffff",
    borderColor: theme === "dark" ? "#334155" : "#e2e8f0",
    borderRadius: "12px",
    color: theme === "dark" ? "#f8fafc" : "#0f172a",
    fontSize: "12px",
  };
  const tooltipLabelStyle = {
    color: theme === "dark" ? "#f8fafc" : "#0f172a",
    fontWeight: 700,
  };
  const tooltipItemStyle = {
    color: theme === "dark" ? "#e2e8f0" : "#334155",
  };

  const [qrTarget, setQrTarget] = useState<{
    fromName: string;
    toName: string;
    amountMinor: number;
    upiLink: string;
    upiId: string;
  } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isAdmin = currentMember?.role === "admin";
  const isClosed = trip.status === "closed";
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["trip", trip.id] });

  const tripStateMutation = useMutation({
    mutationFn: async (action: "close" | "reopen") => {
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Action failed");
      return data;
    },
    onSuccess: (_, action) => {
      toast({
        title:
          action === "close"
            ? "Trip closed & settlement finalized!"
            : "Trip reopened for edits",
        variant: "success",
      });
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Action failed", description: err.message, variant: "error" });
    },
  });

  const deleteTripMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Delete failed");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      queryClient.removeQueries({ queryKey: ["trip", trip.id] });
      toast({ title: "Trip permanently deleted", variant: "success" });
      router.push("/");
    },
    onError: (err: Error) => {
      toast({ title: "Delete failed", description: err.message, variant: "error" });
    },
  });

  const togglePaidMutation = useMutation({
    mutationFn: async (item: SettlementPaymentView) => {
      const res = await fetch(`/api/trips/${trip.id}/settlement`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromMemberId: item.from,
          toMemberId: item.to,
          amountMinor: item.amountMinor,
          isPaid: !item.isPaid,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to update status");
      return data;
    },
    onSuccess: () => {
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Update failed", description: err.message, variant: "error" });
    },
  });

  const categoryChartData = analytics.categoryBreakdown.map((item) => ({
    name: CATEGORY_META[item.category]?.label ?? item.category,
    value: fromMinorUnits(item.amountMinor, trip.baseCurrency),
    amountMinor: item.amountMinor,
    color: CATEGORY_META[item.category]?.color ?? "#64748B",
    percent: item.percent,
  }));

  const dayChartData = analytics.dayWiseSpend.map((d) => ({
    day: d.dayLabel,
    date: d.date,
    spend: fromMinorUnits(d.amountMinor, trip.baseCurrency),
  }));

  const paidVsConsumedData = analytics.memberBreakdown.map((mb) => ({
    name: memberMap.get(mb.memberId)?.displayName ?? "Member",
    Paid: fromMinorUnits(mb.paidMinor, trip.baseCurrency),
    Consumed: fromMinorUnits(mb.consumedMinor, trip.baseCurrency),
    netMinor: mb.netMinor,
    paidMinor: mb.paidMinor,
    consumedMinor: mb.consumedMinor,
  }));

  const settlementText = [
    `*${trip.name} — Final Settlement (${trip.origin} → ${trip.destination})*`,
    `Total Spend: ${formatMoney(analytics.totalSpendMinor, trip.baseCurrency)}`,
    "",
    settlement.length === 0
      ? "Everyone is already settled!"
      : settlement
          .map((t) => {
            const from = memberMap.get(t.from)?.displayName ?? "Member";
            const to = memberMap.get(t.to)?.displayName ?? "Member";
            return `• ${from} pays ${to}: ${formatMoney(t.amountMinor, trip.baseCurrency)}${
              t.isPaid ? " ✅ Paid" : ""
            }`;
          })
          .join("\n"),
  ].join("\n");

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(settlementText);
      toast({ title: "Settlement summary copied!", variant: "success" });
    } catch {
      toast({ title: "Copy failed", variant: "error" });
    }
  };

  const handleDownloadPdf = () => {
    try {
      downloadSettledTripPdf(snapshot);
      toast({
        title: "Settled Trip PDF Downloaded",
        description: "Includes route, member balances, charts data, settlement plan & ledger.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "PDF export failed",
        description: err instanceof Error ? err.message : "Could not generate PDF",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Close / Reopen / PDF / Delete Banner */}
      <section
        className={`rounded-2xl border p-5 shadow-xs ${
          isClosed
            ? "border-emerald-500/30 bg-emerald-500/8"
            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              {isClosed ? (
                <Lock className="h-4 w-4 text-emerald-600" />
              ) : (
                <LockOpen className="h-4 w-4 text-[#FF8A2A]" />
              )}
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {isClosed
                  ? "Trip Closed — Official End-of-Trip Analysis"
                  : "Live Trip Preview — Ready to Settle?"}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {isClosed
                ? `Closed on ${trip.closedAt?.slice(0, 10) ?? "today"}. Download the full settlement PDF report below.`
                : "Close the trip when finished to lock expenses and unlock the official settled PDF report."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isClosed && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 cursor-pointer"
              >
                <FileDown className="h-4 w-4" />
                Download PDF Report
              </button>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  disabled={tripStateMutation.isPending}
                  onClick={() => tripStateMutation.mutate(isClosed ? "reopen" : "close")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer ${
                    isClosed
                      ? "bg-slate-800 hover:bg-slate-700"
                      : "bg-[#1A0F6B] hover:bg-[#271894]"
                  }`}
                >
                  {isClosed ? (
                    <>
                      <LockOpen className="h-4 w-4" />
                      Reopen Trip
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Close Trip & Finalize
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-500/10 px-3.5 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Trip
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Trip Cost
          </p>
          <p className="mt-1 text-xl sm:text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(analytics.totalSpendMinor, trip.baseCurrency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Avg Per Person
          </p>
          <p className="mt-1 text-xl sm:text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(analytics.perPersonAverageMinor, trip.baseCurrency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Fixed vs Dynamic
          </p>
          <p className="mt-1 text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(analytics.fixedSpendMinor, trip.baseCurrency)}
            <span className="text-slate-400 font-normal"> / </span>
            {formatMoney(analytics.dynamicSpendMinor, trip.baseCurrency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Transfers Minimized
          </p>
          <p className="mt-1 text-xl sm:text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {rawDebts.length} → {settlement.length}
          </p>
        </div>
      </section>

      {/* Settlement Plan */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Minimized Settlement Plan
            </h3>
            <p className="text-xs text-slate-500">
              Exact bitmask-DP optimal transfers. Mark payments settled as friends pay up.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Text
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(settlementText)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Share WhatsApp
            </a>
          </div>
        </div>

        {settlement.length === 0 ? (
          <div className="rounded-2xl bg-emerald-500/10 p-5 text-center text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            Zero transfers needed — everyone is completely square!
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {settlement.map((t) => {
              const fromMember = memberMap.get(t.from);
              const toMember = memberMap.get(t.to);
              const fromName = fromMember?.displayName ?? "Member";
              const toName = toMember?.displayName ?? "Member";
              const amountMajor = fromMinorUnits(t.amountMinor, trip.baseCurrency);
              const upiId = toMember?.upiId;
              const upiLink = upiId
                ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
                    toName
                  )}&am=${amountMajor.toFixed(2)}&cu=${trip.baseCurrency}&tn=${encodeURIComponent(
                    `TripSplit ${trip.name}`
                  )}`
                : null;

              return (
                <div
                  key={t.id}
                  className={`rounded-2xl border p-4 transition-all ${
                    t.isPaid
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <span className="text-rose-600 dark:text-rose-400">{fromName}</span>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                      <span className="text-emerald-600 dark:text-emerald-400">{toName}</span>
                    </div>
                    <span className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(t.amountMinor, trip.baseCurrency)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {upiLink && upiId ? (
                        <>
                          <a
                            href={upiLink}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1A0F6B] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#271894]"
                          >
                            <Smartphone className="h-3 w-3" />
                            Pay UPI
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setQrTarget({
                                fromName,
                                toName,
                                amountMinor: t.amountMinor,
                                upiLink,
                                upiId,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <QrCode className="h-3 w-3" />
                            QR
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Add UPI ID in Members for 1-tap pay
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => togglePaidMutation.mutate(t)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        t.isPaid
                          ? "bg-emerald-600 text-white"
                          : "border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t.isPaid ? "Settled" : "Mark Paid"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Category-Wise Breakdown
          </h3>
          {categoryChartData.length === 0 ? (
            <p className="mt-6 text-xs text-slate-400 text-center">No expenses yet.</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 items-center">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {categoryChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipContentStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipItemStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {categoryChartData.map((c) => (
                  <div key={c.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      {c.name} ({c.percent}%)
                    </span>
                    <span className="font-bold tabular-nums">
                      {formatMoney(c.amountMinor, trip.baseCurrency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Day-Wise Spending Trend
          </h3>
          {dayChartData.length === 0 ? (
            <p className="mt-6 text-xs text-slate-400 text-center">No days logged yet.</p>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dayChartData}>
                  <defs>
                    <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF8A2A" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#FF8A2A" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={tooltipContentStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                  />
                  <Area
                    type="monotone"
                    dataKey="spend"
                    stroke="#FF8A2A"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#spendFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Paid vs Consumed Per Person */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Who Paid vs. Who Consumed
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Side-by-side comparison of out-of-pocket payments vs. actual fair consumption.
        </p>

        {paidVsConsumedData.length > 0 && (
          <>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paidVsConsumedData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={tooltipContentStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                  />
                  <Legend />
                  <Bar dataKey="Paid" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Consumed" fill="#FF8A2A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 font-semibold">Member</th>
                    <th className="py-2 font-semibold text-right">Paid</th>
                    <th className="py-2 font-semibold text-right">Consumed</th>
                    <th className="py-2 font-semibold text-right">Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {paidVsConsumedData.map((row) => (
                    <tr key={row.name}>
                      <td className="py-2.5 font-bold text-slate-900 dark:text-white">
                        {row.name}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">
                        {formatMoney(row.paidMinor, trip.baseCurrency)}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">
                        {formatMoney(row.consumedMinor, trip.baseCurrency)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-extrabold tabular-nums ${
                          row.netMinor > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : row.netMinor < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-500"
                        }`}
                      >
                        {row.netMinor > 0 ? "+" : ""}
                        {formatMoney(row.netMinor, trip.baseCurrency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* UPI QR Modal */}
      {qrTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold">Scan to Pay via UPI</h4>
              <button
                type="button"
                onClick={() => setQrTarget(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="inline-block rounded-2xl bg-white p-4 shadow-inner border border-slate-100">
              <QRCodeSVG value={qrTarget.upiLink} size={180} />
            </div>
            <p className="mt-3 text-base font-extrabold tabular-nums">
              {formatMoney(qrTarget.amountMinor, trip.baseCurrency)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {qrTarget.fromName} → {qrTarget.toName} ({qrTarget.upiId})
            </p>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Permanently Delete Trip?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will permanently erase <span className="font-bold">{trip.name}</span>,
              including all route stops, expenses, balances, and member history. This action
              cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteTripMutation.isPending}
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteTripMutation.isPending}
                onClick={() => deleteTripMutation.mutate()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
              >
                {deleteTripMutation.isPending ? "Deleting..." : "Yes, Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}