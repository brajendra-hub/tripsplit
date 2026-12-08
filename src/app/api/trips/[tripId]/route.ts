import { z } from "zod";
import { ensureDbReady } from "@/lib/db/client";
import { getSessionToken } from "@/lib/auth";
import { getTripSnapshot, logActivity } from "@/lib/tripService";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { broadcastTripUpdate } from "@/lib/realtime";

const UpdateTripSchema = z.object({
  action: z.enum(["close", "reopen", "update_settings"]),
  name: z.string().trim().min(2).max(80).optional(),
  plannedBudgetMinor: z.number().int().nonnegative().nullable().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const sessionToken = await getSessionToken();
  const snapshot = await getTripSnapshot(tripId, sessionToken);
  if (!snapshot) {
    return jsonError("NOT_FOUND", "Trip not found", 404);
  }
  return jsonOk(snapshot);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  if (auth.member.role !== "admin") {
    return jsonError(
      "FORBIDDEN",
      "Only Trip Admins can close, reopen, or change trip settings.",
      403
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Invalid request body");
  }

  const parsed = UpdateTripSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid update payload"
    );
  }

  const db = await ensureDbReady();
  const now = new Date().toISOString();
  const input = parsed.data;

  if (input.action === "close") {
    const snap = await getTripSnapshot(tripId, auth.sessionToken);
    if (!snap) return jsonError("NOT_FOUND", "Trip not found", 404);

    await db.execute({
      sql: `UPDATE trips
            SET status = 'closed', closed_at = ?, settlement_snapshot = ?, version = version + 1
            WHERE id = ?`,
      args: [
        now,
        JSON.stringify({
          totalSpendMinor: snap.analytics.totalSpendMinor,
          settlement: snap.settlement,
        }),
        tripId,
      ],
    });

    await logActivity({
      tripId,
      actorMemberId: auth.member.id,
      actorName: auth.member.displayName,
      action: "trip_closed",
      summary: `${auth.member.displayName} closed the trip and finalized settlement`,
    });

    broadcastTripUpdate({
      type: "trip_updated",
      tripId,
      actorName: auth.member.displayName,
      summary: "Trip closed for final settlement",
      at: now,
    });
    return jsonOk({ status: "closed" });
  }

  if (input.action === "reopen") {
    await db.execute({
      sql: `UPDATE trips SET status = 'open', closed_at = NULL, version = version + 1 WHERE id = ?`,
      args: [tripId],
    });

    await logActivity({
      tripId,
      actorMemberId: auth.member.id,
      actorName: auth.member.displayName,
      action: "trip_reopened",
      summary: `${auth.member.displayName} reopened the trip for new edits`,
    });

    broadcastTripUpdate({
      type: "trip_updated",
      tripId,
      actorName: auth.member.displayName,
      summary: "Trip reopened",
      at: now,
    });
    return jsonOk({ status: "open" });
  }

  await db.execute({
    sql: `UPDATE trips
          SET name = COALESCE(?, name),
              planned_budget_minor = ?,
              version = version + 1
          WHERE id = ?`,
    args: [input.name ?? null, input.plannedBudgetMinor ?? null, tripId],
  });

  broadcastTripUpdate({
    type: "trip_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: "Updated trip settings",
    at: now,
  });

  return jsonOk({ updated: true });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  if (auth.member.role !== "admin") {
    return jsonError(
      "FORBIDDEN",
      "Only Trip Admins can permanently delete a trip.",
      403
    );
  }

  const db = await ensureDbReady();
  const tx = await db.transaction("write");
  try {
    await tx.execute({
      sql: `DELETE FROM expense_shares WHERE expense_id IN (SELECT id FROM expenses WHERE trip_id = ?)`,
      args: [tripId],
    });
    await tx.execute({
      sql: `DELETE FROM expenses WHERE trip_id = ?`,
      args: [tripId],
    });
    await tx.execute({
      sql: `DELETE FROM stops WHERE trip_id = ?`,
      args: [tripId],
    });
    await tx.execute({
      sql: `DELETE FROM settlement_payments WHERE trip_id = ?`,
      args: [tripId],
    });
    await tx.execute({
      sql: `DELETE FROM activity_log WHERE trip_id = ?`,
      args: [tripId],
    });
    await tx.execute({
      sql: `DELETE FROM members WHERE trip_id = ?`,
      args: [tripId],
    });
    await tx.execute({
      sql: `DELETE FROM trips WHERE id = ?`,
      args: [tripId],
    });
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  return jsonOk({ deleted: true, tripId });
}