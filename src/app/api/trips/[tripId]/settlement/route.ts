import { z } from "zod";
import { ensureDbReady } from "@/lib/db/client";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { logActivity } from "@/lib/tripService";
import { broadcastTripUpdate } from "@/lib/realtime";

const TogglePaidSchema = z.object({
  fromMemberId: z.string().min(1),
  toMemberId: z.string().min(1),
  amountMinor: z.number().int().positive(),
  isPaid: z.boolean(),
});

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

  const parsed = TogglePaidSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", "Invalid settlement payload");
  }

  const input = parsed.data;
  const db = await ensureDbReady();
  const id = `${tripId}:${input.fromMemberId}:${input.toMemberId}:${input.amountMinor}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO settlement_payments (id, trip_id, from_member_id, to_member_id, amount_minor, is_paid, paid_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET is_paid = excluded.is_paid, paid_at = excluded.paid_at`,
    args: [
      id,
      tripId,
      input.fromMemberId,
      input.toMemberId,
      input.amountMinor,
      input.isPaid ? 1 : 0,
      input.isPaid ? now : null,
    ],
  });

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "settlement_updated",
    summary: `${auth.member.displayName} marked a settlement payment as ${
      input.isPaid ? "paid" : "pending"
    }`,
  });

  broadcastTripUpdate({
    type: "settlement_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: input.isPaid ? "Marked settlement paid" : "Marked settlement pending",
    at: now,
  });

  return jsonOk({ isPaid: input.isPaid });
}
