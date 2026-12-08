"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  ArrowRight,
  Compass,
  MapPin,
  Plus,
  Route,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { formatMoney, type TravelMode } from "@/lib/engine";
import { useToast } from "@/components/providers/AppProviders";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { CURRENCIES, TRAVEL_MODE_META } from "@/components/shared/constants";

interface TripListItem {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  joinCode: string;
  status: string;
  memberCount: number;
  totalSpendMinor: number;
}

export default function HomePage() {
  const router = useRouter();
  const { toast } = useToast();

  const [joinCode, setJoinCode] = useState("");
  const [form, setForm] = useState({
    name: "",
    origin: "",
    destination: "",
    startDate: "2026-12-07",
    endDate: "2026-12-12",
    baseCurrency: "INR",
    creatorName: "",
    creatorUpiId: "",
    plannedBudgetMajor: "",
    initialTravelMode: "train" as TravelMode,
  });

  const tripsQuery = useQuery<{ trips: TripListItem[] }>({
    queryKey: ["trips"],
    queryFn: async () => {
      const res = await fetch("/api/trips");
      if (!res.ok) throw new Error("Failed to load trips");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        origin: form.origin,
        destination: form.destination,
        startDate: form.startDate,
        endDate: form.endDate,
        baseCurrency: form.baseCurrency,
        creatorName: form.creatorName,
        creatorUpiId: form.creatorUpiId || undefined,
        plannedBudgetMajor: form.plannedBudgetMajor
          ? Number(form.plannedBudgetMajor)
          : undefined,
        initialTravelMode: form.initialTravelMode,
      };
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not create trip");
      return data as { tripId: string; joinCode: string };
    },
    onSuccess: ({ tripId, joinCode: code }) => {
      toast({
        title: "Trip created!",
        description: `Share join code ${code} with your group.`,
        variant: "success",
      });
      router.push(`/trip/${tripId}`);
    },
    onError: (err: Error) => {
      toast({
        title: "Couldn't create trip",
        description: err.message,
        variant: "error",
      });
    },
  });

  const handleJoinLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/join/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/10 via-slate-50 to-orange-500/5 dark:from-indigo-950/40 dark:via-slate-950 dark:to-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/80 dark:bg-slate-950/80 backdrop-blur-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A0F6B] text-white shadow-sm">
              <Compass className="h-5 w-5 text-[#FF8A2A]" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Trip<span className="text-[#FF8A2A]">Split</span>
              </span>
              <span className="ml-2 hidden rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 sm:inline-block">
                Collaborative Route & Settlement
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1A0F6B] via-[#26198A] to-slate-900 p-6 sm:p-10 text-white shadow-xl">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#FF8A2A]/20 blur-3xl" />
          <div className="relative z-10 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-orange-200">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF8A2A]" />
              Deterministic Integer-Paise Engine · Real-Time Group Sync
            </div>
            <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Plan every stop together.{" "}
              <span className="text-[#FF8A2A]">Settle in minimal transfers.</span>
            </h1>
            <p className="mt-3 text-sm sm:text-base text-indigo-100/90 max-w-2xl leading-relaxed">
              Multi-stop routes with custom travel modes, smart late-joiner & early-leaver
              expense rules, live running balances, and optimal zero-sum debt simplification.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <form onSubmit={handleJoinLookup} className="flex items-center gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter join code (e.g. RJ7K2Q)"
                  maxLength={10}
                  className="w-48 sm:w-64 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-mono uppercase tracking-wider text-white placeholder:text-indigo-200/60 focus:border-[#FF8A2A] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-[#FF8A2A] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-orange-950/30 hover:bg-orange-500 transition-colors cursor-pointer"
                >
                  Join Trip
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { icon: Route, label: "Multi-stop Routes", sub: "Insert & reorder live" },
                { icon: Users, label: "Late-Joiner Safe", sub: "Auto day eligibility" },
                { icon: Wallet, label: "Exact Integer Math", sub: "Zero paisa lost" },
                { icon: MapPin, label: "Interactive OSM Map", sub: "+ AI Stop Guides" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 backdrop-blur-sm"
                >
                  <item.icon className="h-4 w-4 text-[#FF8A2A]" />
                  <p className="mt-1.5 text-xs font-bold">{item.label}</p>
                  <p className="text-[11px] text-indigo-200/80">{item.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Main Grid: Create Trip + Recent Trips */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Create Trip Card */}
          <section className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/10 text-[#FF8A2A]">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Create a New Group Trip
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No signup required — get an instant shareable invite link & join code.
                </p>
              </div>
            </div>

            <form
              className="mt-6 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Trip Name
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Goa New Year Escape"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] dark:focus:border-[#FF8A2A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Origin Stop
                  </label>
                  <input
                    required
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                    placeholder="e.g. Patna"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] dark:focus:border-[#FF8A2A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Destination Stop
                  </label>
                  <input
                    required
                    value={form.destination}
                    onChange={(e) => setForm({ ...form, destination: e.target.value })}
                    placeholder="e.g. Gangtok"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] dark:focus:border-[#FF8A2A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your Name (Trip Admin)
                  </label>
                  <input
                    required
                    value={form.creatorName}
                    onChange={(e) => setForm({ ...form, creatorName: e.target.value })}
                    placeholder="e.g. Aman"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Initial Travel Mode
                  </label>
                  <select
                    value={form.initialTravelMode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        initialTravelMode: e.target.value as TravelMode,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  >
                    {Object.entries(TRAVEL_MODE_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Base Currency
                  </label>
                  <select
                    value={form.baseCurrency}
                    onChange={(e) => setForm({ ...form, baseCurrency: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Planned Budget (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.plannedBudgetMajor}
                    onChange={(e) =>
                      setForm({ ...form, plannedBudgetMajor: e.target.value })
                    }
                    placeholder="e.g. 25000"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your UPI ID (Optional — for instant 1-tap settlement QR)
                  </label>
                  <input
                    value={form.creatorUpiId}
                    onChange={(e) => setForm({ ...form, creatorUpiId: e.target.value })}
                    placeholder="e.g. aman@okicici"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1A0F6B] px-5 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#271894] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {createMutation.isPending ? "Planning Route & Creating Trip..." : "Launch Trip & Get Invite Code"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>

          {/* Your Trips */}
          <section className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm flex flex-col">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Your Trips
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Jump back into a trip you joined or created.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tripsQuery.data?.trips.length ?? 0}
              </span>
            </div>

            <div className="mt-5 flex-1 space-y-3">
              {tripsQuery.isLoading ? (
                <>
                  <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                </>
              ) : tripsQuery.data?.trips.length ? (
                tripsQuery.data.trips.map((t) => (
                  <Link
                    key={t.id}
                    href={`/trip/${t.id}`}
                    className="group block rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-[#FF8A2A] dark:hover:border-[#FF8A2A] transition-all hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-900 dark:text-white group-hover:text-[#1A0F6B] dark:group-hover:text-[#FF8A2A] transition-colors">
                            {t.name}
                          </h3>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {t.origin} → {t.destination} · {t.startDate} to {t.endDate}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          t.status === "closed"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {t.status === "closed" ? "Settled" : "Open"}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-mono text-[11px] rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5">
                        Code: {t.joinCode}
                      </span>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span>{t.memberCount} members</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatMoney(t.totalSpendMinor, t.baseCurrency)}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center">
                  <Compass className="h-10 w-10 text-slate-300 dark:text-slate-700" />
                  <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No trips in this browser yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Create a new trip on the left or enter a join code above to get started.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}