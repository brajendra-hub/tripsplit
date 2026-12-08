import crypto from "node:crypto";
import { generateKeyBetween } from "fractional-indexing";
import { ensureDbReady } from "@/lib/db/client";
import { toMinorUnits } from "@/lib/engine";
import { CreateTripSchema } from "@/lib/validation";
import { planMultiStopRoute } from "@/lib/stopGuide";
import { makeJoinCode } from "@/lib/tripService";
import {
  attachSessionCookie,
  getOrCreateSessionToken,
  jsonError,
  jsonOk,
} from "@/lib/apiHelpers";
import { getSessionToken } from "@/lib/auth";

export async function GET() {
  const db = await ensureDbReady();
  const sessionToken = await getSessionToken();

  if (!sessionToken) {
    return jsonOk({ trips: [] });
  }

  const res = await db.execute({
    sql: `SELECT t.*,
            (SELECT COUNT(*) FROM members m2 WHERE m2.trip_id = t.id) AS member_count,
            (SELECT COALESCE(SUM(e.amount_minor), 0) FROM expenses e WHERE e.trip_id = t.id AND e.deleted_at IS NULL) AS total_spend_minor
          FROM trips t
          WHERE t.id IN (SELECT trip_id FROM members WHERE session_token = ?)
            AND t.is_demo = 0
          ORDER BY t.created_at DESC
          LIMIT 25`,
    args: [sessionToken],
  });

  const trips = res.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    origin: String(r.origin),
    destination: String(r.destination),
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    baseCurrency: String(r.base_currency),
    joinCode: String(r.join_code),
    status: String(r.status),
    memberCount: Number(r.member_count ?? 0),
    totalSpendMinor: Number(r.total_spend_minor ?? 0),
    createdAt: String(r.created_at),
  }));

  return jsonOk({ trips });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = CreateTripSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid trip details"
    );
  }

  const input = parsed.data;
  if (input.endDate < input.startDate) {
    return jsonError("INVALID_DATES", "End date cannot be earlier than start date");
  }

  const { token, isNew } = await getOrCreateSessionToken();
  const db = await ensureDbReady();

  const tripId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const joinCode = makeJoinCode();
  const now = new Date().toISOString();
  const currency = input.baseCurrency.toUpperCase();
  const plannedBudgetMinor =
    input.plannedBudgetMajor && input.plannedBudgetMajor > 0
      ? toMinorUnits(input.plannedBudgetMajor, currency)
      : null;

  const plannedStops = await planMultiStopRoute({
    origin: input.origin,
    destination: input.destination,
    startDate: input.startDate,
    endDate: input.endDate,
    baseCurrency: currency,
    plannedBudgetMajor: input.plannedBudgetMajor ?? null,
    initialTravelMode: input.initialTravelMode,
  });

  const positions: string[] = [];
  let prevPos: string | null = null;
  for (let i = 0; i < plannedStops.length; i++) {
    const nextPos = generateKeyBetween(prevPos, null);
    positions.push(nextPos);
    prevPos = nextPos;
  }

  const tx = await db.transaction("write");
  try {
    await tx.execute({
      sql: `INSERT INTO trips (id, name, origin, destination, start_date, end_date, base_currency, join_code, status, is_demo, planned_budget_minor, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 0, ?, ?)`,
      args: [
        tripId,
        input.name,
        input.origin,
        input.destination,
        input.startDate,
        input.endDate,
        currency,
        joinCode,
        plannedBudgetMinor,
        now,
      ],
    });

    await tx.execute({
      sql: `INSERT INTO members (id, trip_id, session_token, display_name, upi_id, role, joined_at, joined_on)
            VALUES (?, ?, ?, ?, ?, 'admin', ?, ?)`,
      args: [
        memberId,
        tripId,
        token,
        input.creatorName,
        input.creatorUpiId?.trim() || null,
        now,
        input.startDate,
      ],
    });

    for (let i = 0; i < plannedStops.length; i++) {
      const stop = plannedStops[i];
      await tx.execute({
        sql: `INSERT INTO stops (id, trip_id, position, name, lat, lng, arrive_at, depart_at, stay_minutes, notes, mode_to_next, ai_guide_json, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          tripId,
          positions[i],
          stop.name,
          stop.lat,
          stop.lng,
          stop.arriveAt,
          stop.departAt,
          stop.stayMinutes,
          stop.notes,
          stop.modeToNext,
          JSON.stringify(stop.aiGuide),
          now,
        ],
      });
    }

    const routeSummary = plannedStops.map((s) => s.name).join(" → ");
    await tx.execute({
      sql: `INSERT INTO activity_log (trip_id, actor_member_id, actor_name, action, summary, created_at)
            VALUES (?, ?, ?, 'trip_created', ?, ?)`,
      args: [
        tripId,
        memberId,
        input.creatorName,
        `Created trip "${input.name}" (${routeSummary})`,
        now,
      ],
    });

    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  return attachSessionCookie(
    jsonOk({ tripId, joinCode, memberId }, 201),
    token,
    isNew
  );
}