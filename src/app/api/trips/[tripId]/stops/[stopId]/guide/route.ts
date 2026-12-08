import { ensureDbReady } from "@/lib/db/client";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { generateStopGuide } from "@/lib/stopGuide";

export async function POST(
  _req: Request,
  context: { params: Promise<{ tripId: string; stopId: string }> }
) {
  const { tripId, stopId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  const db = await ensureDbReady();
  const stopsRes = await db.execute({
    sql: `SELECT id, name, mode_to_next, ai_guide_json FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
    args: [tripId],
  });

  const idx = stopsRes.rows.findIndex((r) => String(r.id) === stopId);
  if (idx < 0) {
    return jsonError("NOT_FOUND", "Stop not found", 404);
  }

  const current = stopsRes.rows[idx];
  if (current.ai_guide_json) {
    return jsonOk({
      guide: JSON.parse(String(current.ai_guide_json)),
      cached: true,
    });
  }

  const prev = idx > 0 ? stopsRes.rows[idx - 1] : null;
  const guide = await generateStopGuide({
    stopName: String(current.name),
    previousStopName: prev ? String(prev.name) : null,
    modeFromPrev: prev ? String(prev.mode_to_next) : null,
  });

  await db.execute({
    sql: `UPDATE stops SET ai_guide_json = ? WHERE id = ? AND trip_id = ?`,
    args: [JSON.stringify(guide), stopId, tripId],
  });

  return jsonOk({ guide, cached: false });
}
