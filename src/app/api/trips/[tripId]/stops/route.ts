import crypto from "node:crypto";
import { generateKeyBetween } from "fractional-indexing";
import type { TravelMode } from "@/lib/engine";
import { ensureDbReady } from "@/lib/db/client";
import { CreateStopSchema, ReorderStopSchema } from "@/lib/validation";
import { resolvePlaceCoordinates } from "@/lib/cityCoords";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { logActivity } from "@/lib/tripService";
import { broadcastTripUpdate } from "@/lib/realtime";

async function syncTripEndpoints(
  tx: Awaited<ReturnType<Awaited<ReturnType<typeof ensureDbReady>>["transaction"]>>,
  tripId: string
) {
  const stopsRes = await tx.execute({
    sql: `SELECT name FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
    args: [tripId],
  });
  if (stopsRes.rows.length > 0) {
    const origin = String(stopsRes.rows[0].name);
    const destination = String(stopsRes.rows[stopsRes.rows.length - 1].name);
    await tx.execute({
      sql: `UPDATE trips SET origin = ?, destination = ? WHERE id = ?`,
      args: [origin, destination, tripId],
    });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body");
  }

  const parsed = CreateStopSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid stop data"
    );
  }

  const input = parsed.data;
  const db = await ensureDbReady();
  const stopId = crypto.randomUUID();
  const now = new Date().toISOString();

  const resolvedCoords =
    input.lat !== undefined &&
    input.lat !== null &&
    input.lng !== undefined &&
    input.lng !== null
      ? { lat: input.lat, lng: input.lng }
      : await resolvePlaceCoordinates(input.name);

  const tx = await db.transaction("write");
  try {
    const stopsRes = await tx.execute({
      sql: `SELECT id, position, mode_to_next FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
      args: [tripId],
    });
    const ordered = stopsRes.rows.map((r) => ({
      id: String(r.id),
      position: String(r.position),
      modeToNext: (String(r.mode_to_next || "car")) as TravelMode,
    }));

    let prevPos: string | null = null;
    let nextPos: string | null = null;
    let inheritedMode: TravelMode = input.modeToNext ?? "car";

    if (input.afterStopId) {
      const idx = ordered.findIndex((s) => s.id === input.afterStopId);
      if (idx >= 0) {
        prevPos = ordered[idx].position;
        nextPos = ordered[idx + 1]?.position ?? null;
        if (!input.modeToNext) {
          inheritedMode = ordered[idx].modeToNext;
        }
      } else if (ordered.length > 0) {
        prevPos = ordered[ordered.length - 1].position;
      }
    } else if (input.beforeStopId) {
      const idx = ordered.findIndex((s) => s.id === input.beforeStopId);
      if (idx >= 0) {
        nextPos = ordered[idx].position;
        prevPos = ordered[idx - 1]?.position ?? null;
      } else if (ordered.length > 0) {
        nextPos = ordered[0].position;
      }
    } else if (ordered.length > 0) {
      prevPos = ordered[ordered.length - 1].position;
    }

    const position = generateKeyBetween(prevPos, nextPos);

    await tx.execute({
      sql: `INSERT INTO stops (id, trip_id, position, name, lat, lng, arrive_at, depart_at, stay_minutes, notes, mode_to_next, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        stopId,
        tripId,
        position,
        input.name,
        resolvedCoords?.lat ?? null,
        resolvedCoords?.lng ?? null,
        input.arriveAt ?? null,
        input.departAt ?? null,
        input.stayMinutes ?? null,
        input.notes ?? null,
        inheritedMode,
        now,
      ],
    });

    await syncTripEndpoints(tx, tripId);
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "stop_added",
    summary: `${auth.member.displayName} added stop "${input.name}"`,
  });

  broadcastTripUpdate({
    type: "stop_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Added stop ${input.name}`,
    at: now,
  });

  return jsonOk({ stopId }, 201);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body");
  }

  const parsed = ReorderStopSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid reorder payload"
    );
  }

  const input = parsed.data;
  const db = await ensureDbReady();
  const now = new Date().toISOString();

  const tx = await db.transaction("write");
  try {
    const stopsRes = await tx.execute({
      sql: `SELECT id, position, name, version FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
      args: [tripId],
    });
    const allStops = stopsRes.rows.map((r) => ({
      id: String(r.id),
      position: String(r.position),
      name: String(r.name),
      version: Number(r.version),
    }));

    const target = allStops.find((s) => s.id === input.stopId);
    if (!target) {
      await tx.rollback();
      return jsonError("NOT_FOUND", "Stop not found", 404);
    }

    if (target.version !== input.version) {
      await tx.rollback();
      return jsonError(
        "CONFLICT",
        "Someone else just updated this stop. Syncing the latest route order.",
        409
      );
    }

    const others = allStops.filter((s) => s.id !== input.stopId);
    let prevPos: string | null = null;
    let nextPos: string | null = null;

    if (input.afterStopId) {
      const idx = others.findIndex((s) => s.id === input.afterStopId);
      if (idx >= 0) {
        prevPos = others[idx].position;
        nextPos = others[idx + 1]?.position ?? null;
      }
    } else if (input.beforeStopId) {
      const idx = others.findIndex((s) => s.id === input.beforeStopId);
      if (idx >= 0) {
        nextPos = others[idx].position;
        prevPos = others[idx - 1]?.position ?? null;
      }
    }

    const newPos = generateKeyBetween(prevPos, nextPos);
    const updateRes = await tx.execute({
      sql: `UPDATE stops SET position = ?, version = version + 1, updated_at = ?
            WHERE id = ? AND trip_id = ? AND version = ?`,
      args: [newPos, now, input.stopId, tripId, input.version],
    });

    if (updateRes.rowsAffected === 0) {
      await tx.rollback();
      return jsonError(
        "CONFLICT",
        "Concurrent route edit detected. Please retry after refresh.",
        409
      );
    }

    await syncTripEndpoints(tx, tripId);
    await tx.commit();

    await logActivity({
      tripId,
      actorMemberId: auth.member.id,
      actorName: auth.member.displayName,
      action: "stop_reordered",
      summary: `${auth.member.displayName} reordered stop "${target.name}"`,
    });

    broadcastTripUpdate({
      type: "stop_updated",
      tripId,
      actorName: auth.member.displayName,
      summary: `Reordered ${target.name}`,
      at: now,
    });

    return jsonOk({ position: newPos });
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
