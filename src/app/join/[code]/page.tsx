"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Compass, MapPin, Users } from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

interface JoinPreview {
  trip: {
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
  };
}

export default function JoinTripPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const decodedCode = decodeURIComponent(code).toUpperCase();
  const router = useRouter();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [joinedOn, setJoinedOn] = useState(new Date().toISOString().slice(0, 10));

  const previewQuery = useQuery<JoinPreview>({
    queryKey: ["join-preview", decodedCode],
    queryFn: async () => {
      const res = await fetch(
        `/api/trips/join?code=${encodeURIComponent(decodedCode)}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Trip not found");
      return data;
    },
  });

  const joinMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/trips/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          joinCode: decodedCode,
          displayName,
          upiId: upiId || undefined,
          joinedOn,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not join trip");
      return data as { tripId: string };
    },
    onSuccess: ({ tripId }) => {
      toast({
        title: `Welcome to the trip, ${displayName}!`,
        description: `Joined effective ${joinedOn}. Earlier expenses won't auto-charge you.`,
        variant: "success",
      });
      router.push(`/trip/${tripId}`);
    },
    onError: (err: Error) => {
      toast({ title: "Join failed", description: err.message, variant: "error" });
    },
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            TripSplit Home
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-lg">
          {previewQuery.isLoading ? (
            <div className="space-y-4">
              <div className="h-8 w-2/3 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            </div>
          ) : previewQuery.isError ? (
            <div className="text-center py-6">
              <Compass className="mx-auto h-12 w-12 text-rose-400" />
              <h1 className="mt-3 text-xl font-bold">Invalid Join Code</h1>
              <p className="mt-1 text-sm text-slate-500">
                No trip matches code <span className="font-mono font-bold">{decodedCode}</span>.
              </p>
              <Link
                href="/"
                className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#1A0F6B] px-5 py-2.5 text-sm font-semibold text-white"
              >
                Back to Home
              </Link>
            </div>
          ) : previewQuery.data ? (
            <>
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-mono font-bold text-orange-600 dark:text-orange-300">
                  CODE: {previewQuery.data.trip.joinCode}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  {previewQuery.data.trip.memberCount} in trip
                </span>
              </div>

              <h1 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
                {previewQuery.data.trip.name}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                <MapPin className="h-4 w-4 text-[#FF8A2A]" />
                {previewQuery.data.trip.origin} → {previewQuery.data.trip.destination}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {previewQuery.data.trip.startDate} to {previewQuery.data.trip.endDate} ·{" "}
                {previewQuery.data.trip.baseCurrency}
              </p>

              <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  joinMutation.mutate();
                }}
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your Name
                  </label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Neha"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Join Date (Late-joiner protection)
                  </label>
                  <input
                    type="date"
                    required
                    value={joinedOn}
                    onChange={(e) => setJoinedOn(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Expenses before this date won&apos;t auto-charge you.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    UPI ID (Optional, for receiving payouts)
                  </label>
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. neha@okhdfcbank"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:border-[#1A0F6B] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={joinMutation.isPending}
                  className="w-full rounded-2xl bg-[#FF8A2A] py-3 text-sm font-bold text-white shadow-sm hover:bg-orange-500 disabled:opacity-60 cursor-pointer"
                >
                  {joinMutation.isPending ? "Joining Trip..." : "Join Trip Now"}
                </button>
              </form>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}
