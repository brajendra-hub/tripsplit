"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type { StopView } from "@/lib/tripService";
import { TRAVEL_MODE_META } from "@/components/shared/constants";

export function RouteMap({ stops }: { stops: StopView[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const mappableStops = stops
    .map((s, routeIdx) => ({ stop: s, routeNumber: routeIdx + 1 }))
    .filter(
      (
        item
      ): item is {
        stop: StopView & { lat: number; lng: number };
        routeNumber: number;
      } => item.stop.lat !== null && item.stop.lng !== null
    );

  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        zoomControl: true,
        scrollWheelZoom: false,
      }).setView([26.9, 75.8], 6);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(mapRef.current);
    }

    const map = mapRef.current;

    // Clear previous markers & polylines
    map.eachLayer((layer) => {
      if (!(layer instanceof L.TileLayer)) {
        map.removeLayer(layer);
      }
    });

    if (mappableStops.length === 0) return;

    const bounds = L.latLngBounds([]);

    // Draw each leg polyline with its mode color
    for (let i = 0; i < mappableStops.length - 1; i++) {
      const a = mappableStops[i].stop;
      const b = mappableStops[i + 1].stop;
      const meta = TRAVEL_MODE_META[a.modeToNext] ?? TRAVEL_MODE_META.car;
      const line = L.polyline(
        [
          [a.lat, a.lng],
          [b.lat, b.lng],
        ],
        {
          color: meta.color,
          weight: 4,
          opacity: 0.85,
          dashArray: a.modeToNext === "flight" ? "8 6" : undefined,
        }
      ).addTo(map);
      line.bindTooltip(`${a.name} → ${b.name} (${meta.label})`);
    }

    // Draw numbered markers preserving true route position
    mappableStops.forEach(({ stop, routeNumber }) => {
      const isEndpoint = routeNumber === 1 || routeNumber === stops.length;
      const icon = L.divIcon({
        className: "custom-trip-pin",
        html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${
          isEndpoint ? "#1A0F6B" : "#FF8A2A"
        };color:#fff;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);">${routeNumber}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([stop.lat, stop.lng], { icon }).addTo(map);
      marker.bindPopup(
        `<div style="min-width:140px">
          <strong>${routeNumber}. ${stop.name}</strong>
          ${stop.notes ? `<p style="margin:4px 0 0;font-size:12px">${stop.notes}</p>` : ""}
        </div>`
      );
      bounds.extend([stop.lat, stop.lng]);
    });

    if (mappableStops.length === 1) {
      map.setView([mappableStops[0].stop.lat, mappableStops[0].stop.lng], 10);
    } else {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [mappableStops, stops.length]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  if (mappableStops.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-sm text-slate-500">
        No coordinates resolved for these stops yet. Edit a stop name to place it on the map.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        className="h-80 sm:h-96 w-full rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-inner"
      />
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        {Object.entries(TRAVEL_MODE_META).map(([key, meta]) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: meta.color }}
            />
            {meta.shortLabel}
          </span>
        ))}
      </div>
    </div>
  );
}
