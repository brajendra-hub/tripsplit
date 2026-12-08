import { ensureDbReady } from "@/lib/db/client";
import { UpdateStopSchema } from "@/lib/validation";
import { resolvePlaceCoordinates } from "@/lib/cityCoords";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { logActivity } from "@/lib/tripService";
import { broadcastTripUpdate } from "@/lib/realtime";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ tripId: string; stopId: string }> }
) {
  const { tripId, stopId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body");
  }

  const parsed = UpdateStopSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid stop update"
    );
  }

  const input = parsed.data;
  const db = await ensureDbReady();

  const existingRes = await db.execute({
    sql: `SELECT * FROM stops WHERE id = ? AND trip_id = ?`,
    args: [stopId, tripId],
  });
  const existing = existingRes.rows[0];
  if (!existing) {
    return jsonError("NOT_FOUND", "Stop not found", 404);
  }

  if (Number(existing.version) !== input.version) {
    return jsonError(
      "CONFLICT",
      "Another trip member just edited this stop. Refreshing latest details.",
      409,
      {
        latest: {
          id: String(existing.id),
          name: String(existing.name),
          modeToNext: String(existing.mode_to_next),
          version: Number(existing.version),
        },
      }
    );
  }

  const nextName = input.name ?? String(existing.name);
  let nextLat = input.lat !== undefined ? input.lat : (existing.lat !== null ? Number(existing.lat) : null);
  let nextLng = input.lng !== undefined ? input.lng : (existing.lng !== null ? Number(existing.lng) : null);

  if (input.name && input.name !== String(existing.name) && input.lat === undefined) {
    const coords = await resolvePlaceCoordinates(input.name);
    if (coords) {
      nextLat = coords.lat;
      nextLng = coords.lng;
    }
  }

  const nextArrive =
    input.arriveAt === undefined
      ? existing.arrive_at
        ? String(existing.arrive_at)
        : null
      : input.arriveAt;
  const nextDepart =
    input.departAt === undefined
      ? existing.depart_at
        ? String(existing.depart_at)
        : null
      : input.departAt;
  const nextStay =
    input.stayMinutes === undefined
      ? existing.stay_minutes !== null
        ? Number(existing.stay_minutes)
        : null
      : input.stayMinutes;
  const nextNotes =
    input.notes === undefined
      ? existing.notes
        ? String(existing.notes)
        : null
      : input.notes;
  const nextMode = input.modeToNext ?? String(existing.mode_to_next || "car");
  const now = new Date().toISOString();

  const updateRes = await db.execute({
    sql: `UPDATE stops
          SET name = ?, lat = ?, lng = ?, arrive_at = ?, depart_at = ?, stay_minutes = ?,
              notes = ?, mode_to_next = ?,
              ai_guide_json = CASE WHEN ? <> name THEN NULL ELSE ai_guide_json END,
              version = version + 1, updated_at = ?
          WHERE id = ? AND trip_id = ? AND version = ?`,
    args: [
      nextName,
      nextLat,
      nextLng,
      nextArrive,
      nextDepart,
      nextStay,
      nextNotes,
      nextMode,
      nextName,
      now,
      stopId,
      tripId,
      input.version,
    ],
  });

  if (updateRes.rowsAffected === 0) {
    return jsonError(
      "CONFLICT",
      "Concurrent stop edit detected. Please review the latest stop info.",
      409
    );
  }

  // Sync origin/destination if first or last stop name changed
  if (input.name) {
    const stopsRes = await db.execute({
      sql: `SELECT name FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
      args: [tripId],
    });
    if (stopsRes.rows.length > 0) {
      await db.execute({
        sql: `UPDATE trips SET origin = ?, destination = ? WHERE id = ?`,
        args: [
          String(stopsRes.rows[0].name),
          String(stopsRes.rows[stopsRes.rows.length - 1].name),
          tripId,
        ],
      });
    }
  }

  const actionDesc = input.modeToNext
    ? `set travel mode from ${nextName} to ${nextMode}`
    : `updated stop "${nextName}"`;

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "stop_updated",
    summary: `${auth.member.displayName} ${actionDesc}`,
  });

  broadcastTripUpdate({
    type: "stop_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Updated ${nextName}`,
    at: now,
  });

  return jsonOk({ updated: true, version: input.version + 1 });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ tripId: string; stopId: string }> }
) {
  const { tripId, stopId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  const db = await ensureDbReady();
  const countRes = await db.execute({
    sql: `SELECT id, name FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
    args: [tripId],
  });

  if (countRes.rows.length <= 2) {
    return jsonError(
      "MIN_STOPS",
      "A trip route needs at least an origin and a destination stop."
    );
  }

  const target = countRes.rows.find((r) => String(r.id) === stopId);
  if (!target) {
    return jsonError("NOT_FOUND", "Stop not found", 404);
  }

  await db.execute({
    sql: `DELETE FROM stops WHERE id = ? AND trip_id = ?`,
    args: [stopId, tripId],
  });

  const remaining = countRes.rows.filter((r) => String(r.id) !== stopId);
  if (remaining.length > 0) {
    await db.execute({
      sql: `UPDATE trips SET origin = ?, destination = ? WHERE id = ?`,
      args: [
        String(remaining[0].name),
        String(remaining[remaining.length - 1].name),
        tripId,
      ],
    });
  }

  const now = new Date().toISOString();
  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "stop_deleted",
    summary: `${auth.member.displayName} removed stop "${String(target.name)}"`,
  });

  broadcastTripUpdate({
    type: "stop_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Removed ${String(target.name)}`,
    at: now,
  });

  return jsonOk({ deleted: true });
}
