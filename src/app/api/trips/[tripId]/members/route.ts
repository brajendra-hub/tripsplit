import crypto from "node:crypto";
import { z } from "zod";
import { ensureDbReady } from "@/lib/db/client";
import { IsoDateSchema, UpdateMemberSchema } from "@/lib/validation";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { logActivity } from "@/lib/tripService";
import { broadcastTripUpdate } from "@/lib/realtime";

const AddMemberByAdminSchema = z.object({
  displayName: z.string().trim().min(1).max(50),
  role: z.enum(["admin", "member"]).default("member"),
  joinedOn: IsoDateSchema,
  leftOn: IsoDateSchema.nullable().optional(),
  upiId: z.string().trim().max(80).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  if (auth.member.role !== "admin") {
    return jsonError("FORBIDDEN", "Only Trip Admins can add members manually.", 403);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body");
  }

  const parsed = AddMemberByAdminSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid member details"
    );
  }

  const input = parsed.data;
  if (input.leftOn && input.leftOn < input.joinedOn) {
    return jsonError("INVALID_DATES", "Leave date cannot be before join date");
  }

  const db = await ensureDbReady();
  const memberId = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO members (id, trip_id, session_token, display_name, upi_id, role, joined_at, joined_on, left_on)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      memberId,
      tripId,
      `manual-${memberId}`,
      input.displayName,
      input.upiId?.trim() || null,
      input.role,
      now,
      input.joinedOn,
      input.leftOn ?? null,
    ],
  });

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "member_added",
    summary: `${auth.member.displayName} added ${input.displayName} (joined ${input.joinedOn})`,
  });

  broadcastTripUpdate({
    type: "member_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Added ${input.displayName}`,
    at: now,
  });

  return jsonOk({ memberId }, 201);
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

  const parsed = UpdateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid member update"
    );
  }

  const input = parsed.data;
  const isSelf = input.memberId === auth.member.id;
  const isChangingProtected =
    input.role !== undefined ||
    input.joinedOn !== undefined ||
    input.leftOn !== undefined;

  if (isChangingProtected && auth.member.role !== "admin") {
    return jsonError(
      "FORBIDDEN",
      "Only Trip Admins can change roles or join/leave dates.",
      403
    );
  }
  if (!isSelf && auth.member.role !== "admin") {
    return jsonError("FORBIDDEN", "Not allowed to edit another member.", 403);
  }

  const db = await ensureDbReady();
  const targetRes = await db.execute({
    sql: `SELECT * FROM members WHERE id = ? AND trip_id = ?`,
    args: [input.memberId, tripId],
  });
  const target = targetRes.rows[0];
  if (!target) {
    return jsonError("NOT_FOUND", "Member not found", 404);
  }

  const nextJoinedOn = input.joinedOn ?? String(target.joined_on);
  const nextLeftOn =
    input.leftOn === undefined
      ? target.left_on
        ? String(target.left_on)
        : null
      : input.leftOn;

  if (nextLeftOn && nextLeftOn < nextJoinedOn) {
    return jsonError("INVALID_DATES", "Leave date cannot be earlier than join date");
  }

  const nextRole = input.role ?? String(target.role);
  const nextUpi =
    input.upiId === undefined
      ? target.upi_id
        ? String(target.upi_id)
        : null
      : input.upiId;

  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE members
          SET role = ?, joined_on = ?, left_on = ?, upi_id = ?, version = version + 1
          WHERE id = ? AND trip_id = ?`,
    args: [nextRole, nextJoinedOn, nextLeftOn, nextUpi, input.memberId, tripId],
  });

  const targetName = String(target.display_name);
  const summaryParts: string[] = [];
  if (input.leftOn !== undefined) {
    summaryParts.push(
      input.leftOn
        ? `marked ${targetName} as left on ${input.leftOn}`
        : `reactivated ${targetName}`
    );
  }
  if (input.joinedOn !== undefined) {
    summaryParts.push(`set ${targetName}'s join date to ${input.joinedOn}`);
  }
  if (input.role !== undefined) {
    summaryParts.push(`changed ${targetName}'s role to ${input.role}`);
  }
  if (input.upiId !== undefined) {
    summaryParts.push(`updated UPI ID for ${targetName}`);
  }

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "member_updated",
    summary: `${auth.member.displayName} ${summaryParts.join(", ") || `updated ${targetName}`}`,
  });

  broadcastTripUpdate({
    type: "member_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Updated ${targetName}`,
    at: now,
  });

  return jsonOk({ updated: true });
}
