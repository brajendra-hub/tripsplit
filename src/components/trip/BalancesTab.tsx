"use client";

import { ArrowRight, CheckCircle2, GitCompare, TrendingDown, TrendingUp } from "lucide-react";
import { formatMoney, type Transfer } from "@/lib/engine";
import type {
  MemberView,
  SettlementPaymentView,
  TripRecord,
} from "@/lib/tripService";

export function BalancesTab({
  trip,
  members,
  balances,
  rawDebts,
  settlement,
}: {
  trip: TripRecord;
  members: MemberView[];
  balances: Record<string, number>;
  rawDebts: Transfer[];
  settlement: SettlementPaymentView[];
}) {
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const maxAbs = Math.max(
    1,
    ...members.map((m) => Math.abs(balances[m.id] ?? 0))
  );

  return (
    <div className="space-y-6">
      {/* Live Running Balances */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Live Running Balances
            </h2>
            <p className="text-xs text-slate-500">
              Net position = Total paid minus fair share consumed. Sums strictly to zero.
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            Real-time
          </span>
        </div>

        <div className="mt-5 space-y-3.5">
          {members.map((m) => {
            const net = balances[m.id] ?? 0;
            const widthPct = Math.round((Math.abs(net) / maxAbs) * 100);
            const isPositive = net > 0;
            const isNegative = net < 0;

            return (
              <div key={m.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {m.displayName}
                    </span>
                    {m.leftOn && (
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                        Left {m.leftOn}
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 font-extrabold tabular-nums ${
                      isPositive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isNegative
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-slate-500"
                    }`}
                  >
                    {isPositive ? (
                      <>
                        <TrendingUp className="h-3.5 w-3.5" />
                        Gets {formatMoney(net, trip.baseCurrency)}
                      </>
                    ) : isNegative ? (
                      <>
                        <TrendingDown className="h-3.5 w-3.5" />
                        Owes {formatMoney(-net, trip.baseCurrency)}
                      </>
                    ) : (
                      "Settled"
                    )}
                  </span>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isPositive
                        ? "bg-emerald-500"
                        : isNegative
                        ? "bg-rose-500"
                        : "bg-slate-300 dark:bg-slate-700"
                    }`}
                    style={{ width: `${net === 0 ? 4 : Math.max(8, widthPct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Who Owes Whom Right Now Preview */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Who Owes Whom Right Now
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Optimal minimal-transfer preview if you settled right this moment.
        </p>

        {settlement.length === 0 ? (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-4 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
            All balances are completely settled (0 transfers needed)!
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {settlement.map((t) => {
              const fromName = memberMap.get(t.from)?.displayName ?? "Member";
              const toName = memberMap.get(t.to)?.displayName ?? "Member";
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <span className="text-rose-600 dark:text-rose-400">{fromName}</span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                    <span className="text-emerald-600 dark:text-emerald-400">{toName}</span>
                  </div>
                  <span className="font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(t.amountMinor, trip.baseCurrency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Before vs After Debt Simplification Visualizer */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-[#FF8A2A]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Debt Simplification Impact
            </h3>
          </div>
          <span className="rounded-full bg-indigo-500/10 px-2.5 py-1 text-xs font-bold text-[#1A0F6B] dark:text-indigo-300">
            {rawDebts.length} raw → {settlement.length} minimal
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Before (Direct IOUs: {rawDebts.length})
            </p>
            {rawDebts.length === 0 ? (
              <p className="text-xs text-slate-400">No debts yet.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {rawDebts.map((d, i) => (
                  <li key={i} className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>
                      {memberMap.get(d.from)?.displayName} → {memberMap.get(d.to)?.displayName}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatMoney(d.amountMinor, trip.baseCurrency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
              After (Optimal DP: {settlement.length})
            </p>
            {settlement.length === 0 ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                0 transfers needed!
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {settlement.map((s) => (
                  <li
                    key={s.id}
                    className="flex justify-between font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <span>
                      {memberMap.get(s.from)?.displayName} → {memberMap.get(s.to)?.displayName}
                    </span>
                    <span className="font-mono font-bold">
                      {formatMoney(s.amountMinor, trip.baseCurrency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
