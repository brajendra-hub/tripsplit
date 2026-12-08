import { ensureDbReady } from "@/lib/db/client";
import {
  resolveExpenseParticipants,
  splitEqual,
  splitExact,
  splitPercent,
  splitShares,
  toMinorUnits,
  type EngineMember,
} from "@/lib/engine";
import { UpsertExpenseSchema } from "@/lib/validation";
import { jsonError, jsonOk, requireTripMember } from "@/lib/apiHelpers";
import { logActivity } from "@/lib/tripService";
import { broadcastTripUpdate } from "@/lib/realtime";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ tripId: string; expenseId: string }> }
) {
  const { tripId, expenseId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body");
  }

  const parsed = UpsertExpenseSchema.safeParse(body);
  if (!parsed.success || !parsed.data.version) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.success
        ? "Expense version is required for safe concurrent updates"
        : parsed.error.issues[0]?.message ?? "Invalid expense update"
    );
  }

  const input = parsed.data;
  const db = await ensureDbReady();

  const tripRes = await db.execute({
    sql: `SELECT status, base_currency FROM trips WHERE id = ?`,
    args: [tripId],
  });
  const tripRow = tripRes.rows[0];
  if (!tripRow) return jsonError("NOT_FOUND", "Trip not found", 404);
  if (String(tripRow.status) === "closed") {
    return jsonError("TRIP_CLOSED", "Reopen the trip to edit expenses.", 409);
  }

  const existingRes = await db.execute({
    sql: `SELECT version FROM expenses WHERE id = ? AND trip_id = ? AND deleted_at IS NULL`,
    args: [expenseId, tripId],
  });
  const existing = existingRes.rows[0];
  if (!existing) {
    return jsonError("NOT_FOUND", "Expense not found", 404);
  }
  if (Number(existing.version) !== input.version) {
    return jsonError(
      "CONFLICT",
      "Another member just edited this expense. Review the latest figures.",
      409
    );
  }

  const membersRes = await db.execute({
    sql: `SELECT id, display_name, role, joined_on, left_on FROM members WHERE trip_id = ?`,
    args: [tripId],
  });
  const members: EngineMember[] = membersRes.rows.map((r) => ({
    id: String(r.id),
    displayName: String(r.display_name),
    role: String(r.role) === "admin" ? "admin" : "member",
    joinedOn: String(r.joined_on),
    leftOn: r.left_on ? String(r.left_on) : null,
  }));

  let resolution;
  try {
    resolution = resolveExpenseParticipants({
      members,
      spentOn: input.spentOn,
      requestedIds: input.participantIds,
      actorRole: auth.member.role,
      isFixed: input.isFixed,
      allowForceInclude: input.allowForceInclude,
    });
  } catch (err) {
    return jsonError(
      "INELIGIBLE_PARTICIPANT",
      err instanceof Error ? err.message : "Invalid participants",
      403
    );
  }

  const baseCurrency = String(tripRow.base_currency || "INR");
  const amountMinor = toMinorUnits(input.amountMajor, baseCurrency);
  let shares: Record<string, number>;
  let splitMeta: Record<string, number> | null = null;

  try {
    if (input.splitType === "equal") {
      shares = splitEqual(amountMinor, resolution.participantIds, expenseId);
    } else if (input.splitType === "exact") {
      const m: Record<string, number> = {};
      for (const id of resolution.participantIds) {
        m[id] = toMinorUnits(input.exactAllocationsMajor?.[id] ?? 0, baseCurrency);
      }
      shares = splitExact(amountMinor, m);
      splitMeta = m;
    } else if (input.splitType === "percent") {
      const m: Record<string, number> = {};
      for (const id of resolution.participantIds) {
        m[id] = input.percentAllocations?.[id] ?? 0;
      }
      shares = splitPercent(amountMinor, m, expenseId);
      splitMeta = m;
    } else {
      const m: Record<string, number> = {};
      for (const id of resolution.participantIds) {
        m[id] = input.shareWeights?.[id] ?? 1;
      }
      shares = splitShares(amountMinor, m, expenseId);
      splitMeta = m;
    }
  } catch (err) {
    return jsonError(
      "SPLIT_ERROR",
      err instanceof Error ? err.message : "Invalid split"
    );
  }

  const forcedSet = new Set(resolution.forcedIds);
  const now = new Date().toISOString();

  const tx = await db.transaction("write");
  try {
    const upd = await tx.execute({
      sql: `UPDATE expenses
            SET title = ?, amount_minor = ?, category = ?, spent_on = ?, paid_by = ?,
                split_type = ?, split_meta_json = ?, is_fixed = ?,
                version = version + 1, updated_at = ?
            WHERE id = ? AND trip_id = ? AND version = ? AND deleted_at IS NULL`,
      args: [
        input.title,
        amountMinor,
        input.category,
        input.spentOn,
        input.paidBy,
        input.splitType,
        splitMeta ? JSON.stringify(splitMeta) : null,
        input.isFixed ? 1 : 0,
        now,
        expenseId,
        tripId,
        input.version,
      ],
    });
    if (upd.rowsAffected === 0) {
      await tx.rollback();
      return jsonError(
        "CONFLICT",
        "Concurrent expense update detected. Synced latest data.",
        409
      );
    }

    await tx.execute({
      sql: `DELETE FROM expense_shares WHERE expense_id = ?`,
      args: [expenseId],
    });

    for (const [memberId, shareMinor] of Object.entries(shares)) {
      await tx.execute({
        sql: `INSERT INTO expense_shares (expense_id, member_id, share_minor, forced) VALUES (?, ?, ?, ?)`,
        args: [expenseId, memberId, shareMinor, forcedSet.has(memberId) ? 1 : 0],
      });
    }

    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "expense_updated",
    summary: `${auth.member.displayName} updated expense "${input.title}"`,
  });

  broadcastTripUpdate({
    type: "expense_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Updated ${input.title}`,
    at: now,
  });

  return jsonOk({ updated: true, version: (input.version ?? 1) + 1 });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ tripId: string; expenseId: string }> }
) {
  const { tripId, expenseId } = await context.params;
  const auth = await requireTripMember(tripId);
  if (auth.errorResponse) return auth.errorResponse;

  const db = await ensureDbReady();
  const tripRes = await db.execute({
    sql: `SELECT status FROM trips WHERE id = ?`,
    args: [tripId],
  });
  if (tripRes.rows[0] && String(tripRes.rows[0].status) === "closed") {
    return jsonError("TRIP_CLOSED", "Reopen the trip to delete expenses.", 409);
  }

  const expRes = await db.execute({
    sql: `SELECT title, created_by, paid_by FROM expenses WHERE id = ? AND trip_id = ? AND deleted_at IS NULL`,
    args: [expenseId, tripId],
  });
  const exp = expRes.rows[0];
  if (!exp) {
    return jsonError("NOT_FOUND", "Expense not found", 404);
  }

  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE expenses SET deleted_at = ?, updated_at = ? WHERE id = ? AND trip_id = ?`,
    args: [now, now, expenseId, tripId],
  });

  await logActivity({
    tripId,
    actorMemberId: auth.member.id,
    actorName: auth.member.displayName,
    action: "expense_deleted",
    summary: `${auth.member.displayName} deleted expense "${String(exp.title)}"`,
  });

  broadcastTripUpdate({
    type: "expense_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Deleted ${String(exp.title)}`,
    at: now,
  });

  return jsonOk({ deleted: true });
}
