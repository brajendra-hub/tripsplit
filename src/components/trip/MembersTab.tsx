"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Copy,
  Crown,
  History,
  MessageCircle,
  UserCheck,
  UserPlus,
  UserX,
  Wallet,
} from "lucide-react";
import type { ActivityItem, MemberView, TripRecord } from "@/lib/tripService";
import { useToast } from "@/components/providers/AppProviders";

export function MembersTab({
  trip,
  members,
  currentMember,
  activity,
}: {
  trip: TripRecord;
  members: MemberView[];
  currentMember: MemberView | null;
  activity: ActivityItem[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = currentMember?.role === "admin";

  const [newName, setNewName] = useState("");
  const [newJoinedOn, setNewJoinedOn] = useState(trip.startDate);
  const [newUpi, setNewUpi] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editJoinedOn, setEditJoinedOn] = useState("");
  const [editLeftOn, setEditLeftOn] = useState("");
  const [editUpi, setEditUpi] = useState("");

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/join/${trip.joinCode}`
      : `/join/${trip.joinCode}`;

  const copyShare = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${label} copied!`, variant: "success" });
    } catch {
      toast({ title: "Copy failed", description: text, variant: "info" });
    }
  };

  const whatsappInviteUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join "${trip.name}" (${trip.origin} → ${trip.destination}) on TripSplit!\nJoin Code: ${trip.joinCode}\nLink: ${shareUrl}`
  )}`;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["trip", trip.id] });

  const addMemberMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/trips/${trip.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: newName,
          joinedOn: newJoinedOn,
          upiId: newUpi || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to add member");
      return data;
    },
    onSuccess: () => {
      toast({ title: `Added ${newName} to the trip`, variant: "success" });
      setNewName("");
      setNewUpi("");
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't add member", description: err.message, variant: "error" });
    },
  });

  const updateMemberMutation = useMutation({
    mutationFn: async (payload: {
      memberId: string;
      role?: "admin" | "member";
      joinedOn?: string;
      leftOn?: string | null;
      upiId?: string | null;
    }) => {
      const res = await fetch(`/api/trips/${trip.id}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Update failed");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Member updated", variant: "success" });
      setEditingMemberId(null);
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Update failed", description: err.message, variant: "error" });
    },
  });

  return (
    <div className="space-y-6">
      {/* Invite Box */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#1A0F6B] to-indigo-950 p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-200">
              Invite Friends Anytime
            </p>
            <h2 className="mt-1 text-xl font-extrabold tracking-wide font-mono">
              {trip.joinCode}
            </h2>
            <p className="mt-1 text-xs text-indigo-200 break-all">{shareUrl}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyShare(shareUrl, "Invite link")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold hover:bg-white/25 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Link
            </button>
            <a
              href={whatsappInviteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF8A2A] px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-500"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp Invite
            </a>
          </div>
        </div>
      </section>

      {/* Member List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Trip Group ({members.length})
            </h3>
            <p className="text-xs text-slate-500">
              Join and leave dates automatically govern expense eligibility.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {members.map((m) => {
            const isEditing = editingMemberId === m.id;
            const isSelf = m.id === currentMember?.id;

            return (
              <div
                key={m.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/12 font-bold text-[#1A0F6B] dark:text-indigo-300">
                      {m.displayName.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {m.displayName}
                          {isSelf ? " (You)" : ""}
                        </p>
                        {m.role === "admin" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                            <Crown className="h-3 w-3" />
                            Trip Admin
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                            Member
                          </span>
                        )}
                        {m.leftOn && (
                          <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                            Left {m.leftOn}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          Joined {m.joinedOn}
                        </span>
                        {m.upiId && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                            <Wallet className="h-3 w-3" />
                            {m.upiId}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {(isAdmin || isSelf) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingMemberId(null);
                          } else {
                            setEditingMemberId(m.id);
                            setEditJoinedOn(m.joinedOn);
                            setEditLeftOn(m.leftOn ?? "");
                            setEditUpi(m.upiId ?? "");
                          }
                        }}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {isEditing ? "Cancel" : "Edit"}
                      </button>

                      {isAdmin && !m.leftOn && !isSelf && (
                        <button
                          type="button"
                          onClick={() =>
                            updateMemberMutation.mutate({
                              memberId: m.id,
                              leftOn: new Date().toISOString().slice(0, 10),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          Mark Left Today
                        </button>
                      )}

                      {isAdmin && m.leftOn && (
                        <button
                          type="button"
                          onClick={() =>
                            updateMemberMutation.mutate({
                              memberId: m.id,
                              leftOn: null,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-900/50 px-2.5 py-1 text-xs font-semibold text-emerald-600 cursor-pointer"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Reactivate
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing && (
                  <form
                    className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid gap-3 sm:grid-cols-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateMemberMutation.mutate({
                        memberId: m.id,
                        joinedOn: isAdmin ? editJoinedOn : undefined,
                        leftOn: isAdmin ? editLeftOn || null : undefined,
                        upiId: editUpi.trim() || null,
                      });
                    }}
                  >
                    {isAdmin && (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">
                            Joined On (Admin)
                          </label>
                          <input
                            type="date"
                            value={editJoinedOn}
                            onChange={(e) => setEditJoinedOn(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">
                            Left On (Empty = Active)
                          </label>
                          <input
                            type="date"
                            value={editLeftOn}
                            onChange={(e) => setEditLeftOn(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">UPI ID</label>
                      <input
                        value={editUpi}
                        onChange={(e) => setEditUpi(e.target.value)}
                        placeholder="name@bank"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
                      {isAdmin && !isSelf && (
                        <button
                          type="button"
                          onClick={() =>
                            updateMemberMutation.mutate({
                              memberId: m.id,
                              role: m.role === "admin" ? "member" : "admin",
                            })
                          }
                          className="text-xs font-semibold text-[#1A0F6B] dark:text-[#FF8A2A] hover:underline cursor-pointer"
                        >
                          {m.role === "admin" ? "Demote to Member" : "Promote to Trip Admin"}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={updateMemberMutation.isPending}
                        className="ml-auto rounded-xl bg-[#1A0F6B] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Save Member
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>

        {/* Admin Manual Add */}
        {isAdmin && (
          <form
            className="pt-4 border-t border-slate-100 dark:border-slate-800 grid gap-2.5 sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              addMemberMutation.mutate();
            }}
          >
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Add friend manually..."
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <input
              type="date"
              required
              value={newJoinedOn}
              onChange={(e) => setNewJoinedOn(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <input
              value={newUpi}
              onChange={(e) => setNewUpi(e.target.value)}
              placeholder="UPI ID (optional)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={addMemberMutation.isPending}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF8A2A] px-3 py-2 text-xs font-bold text-white hover:bg-orange-500 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Member
            </button>
          </form>
        )}
      </section>

      {/* Activity Feed */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <History className="h-4 w-4 text-[#FF8A2A]" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Live Collaboration Activity
          </h3>
        </div>
        {activity.length === 0 ? (
          <p className="text-xs text-slate-500">No activity recorded yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {activity.slice(0, 12).map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 dark:border-slate-800/70 pb-2 last:border-0 last:pb-0"
              >
                <span className="text-slate-700 dark:text-slate-200">{item.summary}</span>
                <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                  {new Date(item.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
