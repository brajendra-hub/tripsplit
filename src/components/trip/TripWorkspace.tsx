"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  Copy,
  Plus,
  Receipt,
  Route as RouteIcon,
  Scale,
  Trash2,
  Users,
  Wifi,
} from "lucide-react";
import type { ExpenseView, TripSnapshot } from "@/lib/tripService";
import { useToast } from "@/components/providers/AppProviders";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { RouteTab } from "./RouteTab";
import { ExpensesTab } from "./ExpensesTab";
import { BalancesTab } from "./BalancesTab";
import { MembersTab } from "./MembersTab";
import { SummaryTab } from "./SummaryTab";
import { ExpenseSheet } from "./ExpenseSheet";

type TabId = "route" | "expenses" | "balances" | "members" | "summary";

export function TripWorkspace({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabId>("route");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseView | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [joinName, setJoinName] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const tripQuery = useQuery<TripSnapshot>({
    queryKey: ["trip", tripId],
    queryFn: async () => {
      const res = await fetch(`/api/trips/${tripId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load trip");
      return data;
    },
    refetchInterval: 15000,
  });

  useEffect(() => {
    const es = new EventSource(`/api/trips/${tripId}/events`);

    es.addEventListener("connected", () => {
      setLiveConnected(true);
    });

    es.addEventListener("trip_event", (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as {
          summary?: string;
        };
        queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
        if (parsed.summary) {
          toast({
            title: "Live Group Update",
            description: parsed.summary,
            variant: "info",
          });
        }
      } catch {
        queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      }
    });

    es.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      es.close();
    };
  }, [tripId, queryClient, toast]);

  const inlineJoinMutation = useMutation({
    mutationFn: async (joinCode: string) => {
      const res = await fetch("/api/trips/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          joinCode,
          displayName: joinName,
          joinedOn: new Date().toISOString().slice(0, 10),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Join failed");
      return data;
    },
    onSuccess: () => {
      toast({ title: `Joined trip as ${joinName}!`, variant: "success" });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
    },
    onError: (err: Error) => {
      toast({ title: "Join failed", description: err.message, variant: "error" });
    },
  });

  const deleteTripMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/trips/${tripId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to delete trip");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      queryClient.removeQueries({ queryKey: ["trip", tripId] });
      toast({
        title: "Trip permanently deleted",
        description: "All stops, expenses, and member data were cleared.",
        variant: "success",
      });
      router.push("/");
    },
    onError: (err: Error) => {
      toast({ title: "Delete failed", description: err.message, variant: "error" });
    },
  });

  if (tripQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl p-4 space-y-4">
        <div className="h-20 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-64 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-44 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (tripQuery.isError || !tripQuery.data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-extrabold">Trip Not Found</h1>
        <p className="mt-2 text-sm text-slate-500">
          This trip link may be invalid or removed.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-2xl bg-[#1A0F6B] px-5 py-2.5 text-sm font-bold text-white"
        >
          Go to TripSplit Home
        </Link>
      </div>
    );
  }

  const snap = tripQuery.data;
  const { trip, currentMember } = snap;
  const isClosed = trip.status === "closed";
  const isAdmin = currentMember?.role === "admin";

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(trip.joinCode);
      toast({ title: `Join code ${trip.joinCode} copied!`, variant: "success" });
    } catch {
      toast({ title: `Code: ${trip.joinCode}`, variant: "info" });
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof RouteIcon }> = [
    { id: "route", label: "Route", icon: RouteIcon },
    { id: "expenses", label: "Expenses", icon: Receipt },
    { id: "balances", label: "Balances", icon: Scale },
    { id: "members", label: "Members", icon: Users },
    { id: "summary", label: "Summary", icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen pb-24 sm:pb-12 bg-slate-50 dark:bg-slate-950">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-lg">
        <div className="mx-auto max-w-5xl px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Back to all trips"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {trip.name}
                  </h1>
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      liveConnected
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    <Wifi className="h-3 w-3" />
                    {liveConnected ? "Live Sync" : "Syncing"}
                  </span>
                </div>
                <p className="truncate text-xs text-slate-500">
                  {trip.origin} → {trip.destination} · {trip.startDate} to {trip.endDate}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {currentMember && !isClosed && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setSheetOpen(true);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#FF8A2A] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-orange-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Expense
                </button>
              )}
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 hover:border-[#FF8A2A] cursor-pointer"
                title="Copy join code"
              >
                <Copy className="h-3.5 w-3.5 text-[#FF8A2A]" />
                {trip.joinCode}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-500/10 px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-colors cursor-pointer"
                  title="Permanently delete trip"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Delete</span>
                </button>
              )}
              <ThemeToggle />
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden sm:flex items-center gap-1.5 mt-3">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-[#1A0F6B] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 py-6">
        {!currentMember && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inlineJoinMutation.mutate(trip.joinCode);
            }}
            className="mb-6 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                You are viewing this trip in read-only mode
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Enter your name to join as a collaborator and add stops or expenses.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                required
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="Your name"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={inlineJoinMutation.isPending}
                className="rounded-xl bg-[#FF8A2A] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Join Trip
              </button>
            </div>
          </form>
        )}

        {activeTab === "route" && <RouteTab tripId={trip.id} stops={snap.stops} />}

        {activeTab === "expenses" && (
          <ExpensesTab
            trip={trip}
            expenses={snap.expenses}
            members={snap.members}
            onOpenAdd={() => {
              setEditingExpense(null);
              setSheetOpen(true);
            }}
            onOpenEdit={(exp) => {
              setEditingExpense(exp);
              setSheetOpen(true);
            }}
          />
        )}

        {activeTab === "balances" && (
          <BalancesTab
            trip={trip}
            members={snap.members}
            balances={snap.balances}
            rawDebts={snap.rawDebts}
            settlement={snap.settlement}
          />
        )}

        {activeTab === "members" && (
          <MembersTab
            trip={trip}
            members={snap.members}
            currentMember={currentMember}
            activity={snap.activity}
          />
        )}

        {activeTab === "summary" && (
          <SummaryTab
            snapshot={snap}
            trip={trip}
            members={snap.members}
            currentMember={currentMember}
            analytics={snap.analytics}
            rawDebts={snap.rawDebts}
            settlement={snap.settlement}
          />
        )}
      </main>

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

      {/* Floating Quick-Add Expense FAB (Mobile) */}
      {currentMember && !isClosed && (
        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setSheetOpen(true);
          }}
          aria-label="Quick add expense"
          className="sm:hidden fixed bottom-20 right-4 z-40 inline-flex items-center justify-center rounded-full bg-[#FF8A2A] p-3.5 text-white shadow-xl shadow-orange-950/30 hover:bg-orange-500 active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-lg">
        <div className="grid grid-cols-5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center py-2.5 text-[10px] font-bold transition-colors ${
                  active
                    ? "text-[#FF8A2A]"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5 mb-0.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3-Tap Expense Sheet */}
      <ExpenseSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditingExpense(null);
        }}
        tripId={trip.id}
        baseCurrency={trip.baseCurrency}
        tripStartDate={trip.startDate}
        tripEndDate={trip.endDate}
        members={snap.members}
        currentMember={currentMember}
        editingExpense={editingExpense}
      />
    </div>
  );
}