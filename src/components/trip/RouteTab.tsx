"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  GripVertical,
  List,
  Map as MapIcon,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
  Compass,
  X,
} from "lucide-react";
import type { TravelMode } from "@/lib/engine";
import type { StopGuide, StopView } from "@/lib/tripService";
import { useToast } from "@/components/providers/AppProviders";
import { TRAVEL_MODE_META } from "@/components/shared/constants";
import { ModeIcon } from "@/components/shared/ModeIcon";

const DynamicRouteMap = dynamic(
  () => import("./RouteMap").then((m) => m.RouteMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-80 w-full rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
    ),
  }
);

function formatStayDuration(mins: number | null): string | null {
  if (!mins || mins <= 0) return null;
  if (mins < 60) return `${mins}m stay`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    return remHrs > 0 ? `${days}d ${remHrs}h stay` : `${days}d stay`;
  }
  return rem > 0 ? `${hrs}h ${rem}m stay` : `${hrs}h stay`;
}

interface SortableStopCardProps {
  stop: StopView;
  index: number;
  total: number;
  onEdit: (s: StopView) => void;
  onDelete: (s: StopView) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onFetchGuide: (s: StopView) => void;
  guideLoadingId: string | null;
  expandedGuideId: string | null;
}

function SortableStopCard({
  stop,
  index,
  total,
  onEdit,
  onDelete,
  onMove,
  onFetchGuide,
  guideLoadingId,
  expandedGuideId,
}: SortableStopCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stop.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOrigin = index === 0;
  const isDest = index === total - 1;
  const stayLabel = formatStayDuration(stop.stayMinutes);
  const isGuideOpen = expandedGuideId === stop.id && stop.aiGuide;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-sm transition-shadow ${
        isDragging
          ? "border-[#FF8A2A] shadow-xl ring-2 ring-[#FF8A2A]/30 z-20"
          : "border-slate-200 dark:border-slate-800"
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label={`Drag to reorder ${stop.name}`}
          className="mt-1 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 touch-none"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-5 w-5" />
        </button>

        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
            isOrigin || isDest ? "bg-[#1A0F6B]" : "bg-[#FF8A2A]"
          }`}
        >
          {index + 1}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-bold text-slate-900 dark:text-white truncate">
                {stop.name}
              </h3>
              {isOrigin ? (
                <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                  Origin
                </span>
              ) : isDest ? (
                <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                  Destination
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onMove(index, -1)}
                aria-label={`Move ${stop.name} up`}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={index === total - 1}
                onClick={() => onMove(index, 1)}
                aria-label={`Move ${stop.name} down`}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onFetchGuide(stop)}
                disabled={guideLoadingId === stop.id}
                title="Suggest places, local food & travel time"
                className="inline-flex items-center gap-1 rounded-lg bg-orange-500/10 px-2 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-300 hover:bg-orange-500/20 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                {guideLoadingId === stop.id ? "..." : "Guide"}
              </button>
              <button
                type="button"
                onClick={() => onEdit(stop)}
                aria-label={`Edit ${stop.name}`}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              {total > 2 ? (
                <button
                  type="button"
                  onClick={() => onDelete(stop)}
                  aria-label={`Remove ${stop.name}`}
                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {(stop.arriveAt || stop.departAt || stayLabel) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {stop.arriveAt && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Arr: {stop.arriveAt.replace("T", " ")}
                </span>
              )}
              {stop.departAt && (
                <span>· Dep: {stop.departAt.replace("T", " ")}</span>
              )}
              {stayLabel && (
                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-medium">
                  {stayLabel}
                </span>
              )}
            </div>
          )}

          {stop.notes && (
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {stop.notes}
            </p>
          )}

          {isGuideOpen && stop.aiGuide ? (
            <StopGuideCard guide={stop.aiGuide} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StopGuideCard({ guide }: { guide: StopGuide }) {
  return (
    <div className="mt-3 rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 text-xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-bold text-orange-700 dark:text-orange-300 flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          Stop Travel Suggestions ({guide.source === "gemini" ? "Gemini AI" : "Curated"})
        </span>
        <span className="text-[11px] text-slate-500">{guide.estimatedTravelFromPrev}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
            <Compass className="h-3 w-3 text-[#1A0F6B] dark:text-[#FF8A2A]" />
            Places to Visit
          </p>
          <ul className="mt-1 list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
            {guide.placesToVisit.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
            <Utensils className="h-3 w-3 text-[#FF8A2A]" />
            Local Food
          </p>
          <ul className="mt-1 list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
            {guide.localFood.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Tip: {guide.quickTip}
      </p>
    </div>
  );
}

export function RouteTab({
  tripId,
  stops,
}: {
  tripId: string;
  stops: StopView[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<"timeline" | "map">("timeline");
  const [insertAnchor, setInsertAnchor] = useState<{
    afterStopId: string | null;
    label: string;
  } | null>(null);
  const [editingStop, setEditingStop] = useState<StopView | null>(null);
  const [modePickerStop, setModePickerStop] = useState<StopView | null>(null);
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>(null);

  const [newStopForm, setNewStopForm] = useState({
    name: "",
    arriveAt: "",
    departAt: "",
    stayMinutes: "",
    notes: "",
  });

  const [editStopForm, setEditStopForm] = useState({
    name: "",
    arriveAt: "",
    departAt: "",
    stayMinutes: "",
    notes: "",
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } })
  );

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["trip", tripId] });

  const addStopMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/trips/${tripId}/stops`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newStopForm.name,
          afterStopId: insertAnchor?.afterStopId ?? null,
          arriveAt: newStopForm.arriveAt || null,
          departAt: newStopForm.departAt || null,
          stayMinutes: newStopForm.stayMinutes
            ? Number(newStopForm.stayMinutes)
            : null,
          notes: newStopForm.notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to add stop");
      return data;
    },
    onSuccess: () => {
      toast({ title: `Added stop "${newStopForm.name}"`, variant: "success" });
      setInsertAnchor(null);
      setNewStopForm({ name: "", arriveAt: "", departAt: "", stayMinutes: "", notes: "" });
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't add stop", description: err.message, variant: "error" });
    },
  });

  const updateStopMutation = useMutation({
    mutationFn: async (payload: {
      stopId: string;
      version: number;
      body: Record<string, unknown>;
    }) => {
      const res = await fetch(`/api/trips/${tripId}/stops/${payload.stopId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: payload.version, ...payload.body }),
      });
      const data = await res.json();
      if (res.status === 409) {
        invalidate();
        throw new Error(data.message || "Conflict: another member edited this stop.");
      }
      if (!res.ok) throw new Error(data.message || "Failed to update stop");
      return data;
    },
    onSuccess: () => {
      setEditingStop(null);
      setModePickerStop(null);
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Update conflict or error", description: err.message, variant: "warning" });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: async (payload: {
      stopId: string;
      afterStopId: string | null;
      beforeStopId: string | null;
      version: number;
    }) => {
      const res = await fetch(`/api/trips/${tripId}/stops`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.status === 409) {
        invalidate();
        throw new Error(data.message || "Route updated by another member");
      }
      if (!res.ok) throw new Error(data.message || "Failed to reorder stop");
      return data;
    },
    onSuccess: () => {
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Reorder conflict", description: err.message, variant: "warning" });
    },
  });

  const deleteStopMutation = useMutation({
    mutationFn: async (stopId: string) => {
      const res = await fetch(`/api/trips/${tripId}/stops/${stopId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Cannot delete stop");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Stop removed", variant: "info" });
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Delete failed", description: err.message, variant: "error" });
    },
  });

  const guideMutation = useMutation({
    mutationFn: async (stopId: string) => {
      const res = await fetch(`/api/trips/${tripId}/stops/${stopId}/guide`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Guide unavailable");
      return { stopId, guide: data.guide as StopGuide };
    },
    onSuccess: ({ stopId }) => {
      setExpandedGuideId(stopId);
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Guide unavailable", description: err.message, variant: "warning" });
    },
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = stops.findIndex((s) => s.id === active.id);
    const newIndex = stops.findIndex((s) => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const moved = stops[oldIndex];
    const without = stops.filter((s) => s.id !== moved.id);
    const afterStopId = newIndex > 0 ? without[newIndex - 1]?.id ?? null : null;
    const beforeStopId = without[newIndex]?.id ?? null;

    reorderMutation.mutate({
      stopId: moved.id,
      afterStopId,
      beforeStopId,
      version: moved.version,
    });
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= stops.length) return;
    const moved = stops[index];
    const without = stops.filter((s) => s.id !== moved.id);
    const afterStopId =
      targetIndex > 0 ? without[targetIndex - 1]?.id ?? null : null;
    const beforeStopId = without[targetIndex]?.id ?? null;

    reorderMutation.mutate({
      stopId: moved.id,
      afterStopId,
      beforeStopId,
      version: moved.version,
    });
  };

  const openEdit = (stop: StopView) => {
    setEditingStop(stop);
    setEditStopForm({
      name: stop.name,
      arriveAt: stop.arriveAt ?? "",
      departAt: stop.departAt ?? "",
      stayMinutes: stop.stayMinutes ? String(stop.stayMinutes) : "",
      notes: stop.notes ?? "",
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Multi-Stop Route ({stops.length} stops)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tap any travel leg to switch transport mode, or click + between stops to insert a stop.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === "timeline"
                  ? "bg-[#1A0F6B] text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === "map"
                  ? "bg-[#1A0F6B] text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Map
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setInsertAnchor({
                afterStopId: stops[stops.length - 1]?.id ?? null,
                label: "At end of route",
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF8A2A] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-orange-500 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Stop
          </button>
        </div>
      </div>

      {viewMode === "map" ? (
        <DynamicRouteMap stops={stops} />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={stops.map((s) => s.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-1">
              {stops.map((stop, idx) => {
                const nextStop = stops[idx + 1];
                const modeMeta =
                  TRAVEL_MODE_META[stop.modeToNext] ?? TRAVEL_MODE_META.car;

                return (
                  <div key={stop.id}>
                    <SortableStopCard
                      stop={stop}
                      index={idx}
                      total={stops.length}
                      onEdit={openEdit}
                      onDelete={(s) => deleteStopMutation.mutate(s.id)}
                      onMove={handleMove}
                      onFetchGuide={(s) => {
                        if (s.aiGuide && expandedGuideId === s.id) {
                          setExpandedGuideId(null);
                        } else if (s.aiGuide) {
                          setExpandedGuideId(s.id);
                        } else {
                          guideMutation.mutate(s.id);
                        }
                      }}
                      guideLoadingId={
                        guideMutation.isPending ? guideMutation.variables ?? null : null
                      }
                      expandedGuideId={expandedGuideId}
                    />

                    {nextStop && (
                      <div className="relative flex items-center justify-between pl-8 pr-2 py-2.5">
                        <div className="absolute left-11 top-0 bottom-0 w-0.5 bg-slate-200 dark:bg-slate-800" />
                        <button
                          type="button"
                          onClick={() => setModePickerStop(stop)}
                          className={`relative z-10 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-xs transition-transform hover:scale-105 cursor-pointer ${modeMeta.bg}`}
                        >
                          <ModeIcon mode={stop.modeToNext} className="h-3.5 w-3.5" />
                          {modeMeta.label} to {nextStop.name}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setInsertAnchor({
                              afterStopId: stop.id,
                              label: `Between ${stop.name} & ${nextStop.name}`,
                            })
                          }
                          className="relative z-10 inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#FF8A2A] hover:text-[#FF8A2A] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          Insert stop
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Insert Stop Modal */}
      {insertAnchor && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">Add Route Stop</h3>
                <p className="text-xs text-slate-500">{insertAnchor.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setInsertAnchor(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                addStopMutation.mutate();
              }}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Place / City Name</label>
                <input
                  required
                  autoFocus
                  value={newStopForm.name}
                  onChange={(e) => setNewStopForm({ ...newStopForm, name: e.target.value })}
                  placeholder="e.g. Ajmer"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#FF8A2A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Arrival (Optional)</label>
                  <input
                    type="datetime-local"
                    value={newStopForm.arriveAt}
                    onChange={(e) => setNewStopForm({ ...newStopForm, arriveAt: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Departure (Optional)</label>
                  <input
                    type="datetime-local"
                    value={newStopForm.departAt}
                    onChange={(e) => setNewStopForm({ ...newStopForm, departAt: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Stay Duration (minutes, optional)
                </label>
                <input
                  type="number"
                  min="0"
                  value={newStopForm.stayMinutes}
                  onChange={(e) =>
                    setNewStopForm({ ...newStopForm, stayMinutes: e.target.value })
                  }
                  placeholder="e.g. 240"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={newStopForm.notes}
                  onChange={(e) => setNewStopForm({ ...newStopForm, notes: e.target.value })}
                  placeholder="Meeting point, hotel check-in, sights..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={addStopMutation.isPending}
                className="w-full rounded-2xl bg-[#1A0F6B] py-3 text-sm font-bold text-white hover:bg-[#271894] disabled:opacity-60 cursor-pointer"
              >
                {addStopMutation.isPending ? "Adding Stop..." : "Save Stop to Route"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Stop Modal */}
      {editingStop && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit Stop</h3>
              <button
                type="button"
                onClick={() => setEditingStop(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                updateStopMutation.mutate({
                  stopId: editingStop.id,
                  version: editingStop.version,
                  body: {
                    name: editStopForm.name,
                    arriveAt: editStopForm.arriveAt || null,
                    departAt: editStopForm.departAt || null,
                    stayMinutes: editStopForm.stayMinutes
                      ? Number(editStopForm.stayMinutes)
                      : null,
                    notes: editStopForm.notes || null,
                  },
                });
              }}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Stop Name</label>
                <input
                  required
                  value={editStopForm.name}
                  onChange={(e) => setEditStopForm({ ...editStopForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Arrival</label>
                  <input
                    type="datetime-local"
                    value={editStopForm.arriveAt}
                    onChange={(e) =>
                      setEditStopForm({ ...editStopForm, arriveAt: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Departure</label>
                  <input
                    type="datetime-local"
                    value={editStopForm.departAt}
                    onChange={(e) =>
                      setEditStopForm({ ...editStopForm, departAt: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Stay Duration (minutes)</label>
                <input
                  type="number"
                  min="0"
                  value={editStopForm.stayMinutes}
                  onChange={(e) =>
                    setEditStopForm({ ...editStopForm, stayMinutes: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editStopForm.notes}
                  onChange={(e) =>
                    setEditStopForm({ ...editStopForm, notes: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={updateStopMutation.isPending}
                className="w-full rounded-2xl bg-[#1A0F6B] py-3 text-sm font-bold text-white hover:bg-[#271894] disabled:opacity-60 cursor-pointer"
              >
                {updateStopMutation.isPending ? "Saving..." : "Update Stop"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Travel Mode Picker Sheet */}
      {modePickerStop && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Choose Travel Mode</h3>
                <p className="text-xs text-slate-500">
                  Leg departing from {modePickerStop.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModePickerStop(null)}
                className="rounded-lg p-1.5 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {(Object.entries(TRAVEL_MODE_META) as [TravelMode, (typeof TRAVEL_MODE_META)["car"]][]).map(
                ([mode, meta]) => {
                  const active = modePickerStop.modeToNext === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        updateStopMutation.mutate({
                          stopId: modePickerStop.id,
                          version: modePickerStop.version,
                          body: { modeToNext: mode },
                        })
                      }
                      className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left text-sm font-semibold transition-all cursor-pointer ${
                        active
                          ? "border-[#FF8A2A] bg-orange-500/10 text-orange-700 dark:text-orange-300"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                      }`}
                    >
                      <ModeIcon mode={mode} className="h-4 w-4 shrink-0" />
                      {meta.label}
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
