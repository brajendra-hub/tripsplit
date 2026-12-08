import crypto from "node:crypto";
import { ensureDbReady } from "@/lib/db/client";
import { JoinTripSchema } from "@/lib/validation";
import { broadcastTripUpdate } from "@/lib/realtime";
import {
  attachSessionCookie,
  getOrCreateSessionToken,
  jsonError,
  jsonOk,
} from "@/lib/apiHelpers";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code")?.trim().toUpperCase();
  if (!code) {
    return jsonError("MISSING_CODE", "Join code is required");
  }

  const db = await ensureDbReady();
  const res = await db.execute({
    sql: `SELECT t.*,
            (SELECT COUNT(*) FROM members m WHERE m.trip_id = t.id) AS member_count
          FROM trips t
          WHERE UPPER(t.join_code) = ?`,
    args: [code],
  });
  const row = res.rows[0];
  if (!row) {
    return jsonError("NOT_FOUND", "No trip found for that join code", 404);
  }

  return jsonOk({
    trip: {
      id: String(row.id),
      name: String(row.name),
      origin: String(row.origin),
      destination: String(row.destination),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      baseCurrency: String(row.base_currency),
      joinCode: String(row.join_code),
      status: String(row.status),
      memberCount: Number(row.member_count ?? 0),
    },
  });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = JoinTripSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid join request"
    );
  }

  const input = parsed.data;
  const code = input.joinCode.toUpperCase();
  const db = await ensureDbReady();

  const tripRes = await db.execute({
    sql: `SELECT * FROM trips WHERE UPPER(join_code) = ?`,
    args: [code],
  });
  const tripRow = tripRes.rows[0];
  if (!tripRow) {
    return jsonError("NOT_FOUND", "Invalid join code. Double-check with your Trip Admin.", 404);
  }

  const tripId = String(tripRow.id);
  const { token, isNew } = await getOrCreateSessionToken();

  // If this browser session is already a member of this trip, return cleanly
  const existingRes = await db.execute({
    sql: `SELECT id FROM members WHERE trip_id = ? AND session_token = ? LIMIT 1`,
    args: [tripId, token],
  });
  if (existingRes.rows[0]) {
    return attachSessionCookie(
      jsonOk({ tripId, memberId: String(existingRes.rows[0].id), alreadyJoined: true }),
      token,
      isNew
    );
  }

  const now = new Date();
  const joinedAt = now.toISOString();
  const todayIso = joinedAt.slice(0, 10);
  const joinedOn = input.joinedOn ?? todayIso;
  const memberId = crypto.randomUUID();

  const tx = await db.transaction("write");
  try {
    await tx.execute({
      sql: `INSERT INTO members (id, trip_id, session_token, display_name, upi_id, role, joined_at, joined_on)
            VALUES (?, ?, ?, ?, ?, 'member', ?, ?)`,
      args: [
        memberId,
        tripId,
        token,
        input.displayName,
        input.upiId?.trim() || null,
        joinedAt,
        joinedOn,
      ],
    });

    await tx.execute({
      sql: `INSERT INTO activity_log (trip_id, actor_member_id, actor_name, action, summary, created_at)
            VALUES (?, ?, ?, 'member_joined', ?, ?)`,
      args: [
        tripId,
        memberId,
        input.displayName,
        `${input.displayName} joined the trip (effective ${joinedOn})`,
        joinedAt,
      ],
    });

    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  broadcastTripUpdate({
    type: "member_updated",
    tripId,
    actorName: input.displayName,
    summary: `${input.displayName} joined the trip`,
    at: joinedAt,
  });

  return attachSessionCookie(
    jsonOk({ tripId, memberId, joinedOn }, 201),
    token,
    isNew
  );
}
