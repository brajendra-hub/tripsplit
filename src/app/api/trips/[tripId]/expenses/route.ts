import crypto from "node:crypto";
import { ensureDbReady } from "@/lib/db/client";
import {
  convertCurrencyToBaseMinor,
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

function computeAuthoritativeShares(params: {
  expenseId: string;
  amountMinor: number;
  splitType: "equal" | "exact" | "percent" | "shares";
  participantIds: string[];
  baseCurrency: string;
  exactAllocationsMajor?: Record<string, number>;
  percentAllocations?: Record<string, number>;
  shareWeights?: Record<string, number>;
}): { shares: Record<string, number>; splitMeta: Record<string, number> | null } {
  const {
    expenseId,
    amountMinor,
    splitType,
    participantIds,
    baseCurrency,
    exactAllocationsMajor,
    percentAllocations,
    shareWeights,
  } = params;

  if (splitType === "equal") {
    return {
      shares: splitEqual(amountMinor, participantIds, expenseId),
      splitMeta: null,
    };
  }

  if (splitType === "exact") {
    const minorMap: Record<string, number> = {};
    for (const id of participantIds) {
      minorMap[id] = toMinorUnits(exactAllocationsMajor?.[id] ?? 0, baseCurrency);
    }
    return {
      shares: splitExact(amountMinor, minorMap),
      splitMeta: minorMap,
    };
  }

  if (splitType === "percent") {
    const pctMap: Record<string, number> = {};
    for (const id of participantIds) {
      pctMap[id] = percentAllocations?.[id] ?? 0;
    }
    return {
      shares: splitPercent(amountMinor, pctMap, expenseId),
      splitMeta: pctMap,
    };
  }

  const weightMap: Record<string, number> = {};
  for (const id of participantIds) {
    weightMap[id] = shareWeights?.[id] ?? 1;
  }
  return {
    shares: splitShares(amountMinor, weightMap, expenseId),
    splitMeta: weightMap,
  };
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

  const parsed = UpsertExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid expense details"
    );
  }

  const input = parsed.data;
  const db = await ensureDbReady();

  const tripRes = await db.execute({
    sql: `SELECT status, base_currency FROM trips WHERE id = ?`,
    args: [tripId],
  });
  const tripRow = tripRes.rows[0];
  if (!tripRow) {
    return jsonError("NOT_FOUND", "Trip not found", 404);
  }
  if (String(tripRow.status) === "closed") {
    return jsonError(
      "TRIP_CLOSED",
      "This trip is closed. Reopen it as Trip Admin to add new expenses.",
      409
    );
  }

  const expenseId = input.id ?? crypto.randomUUID();
  const existingExp = await db.execute({
    sql: `SELECT id FROM expenses WHERE id = ? AND trip_id = ? AND deleted_at IS NULL`,
    args: [expenseId, tripId],
  });
  if (existingExp.rows[0]) {
    // Idempotent retry protection
    return jsonOk({ expenseId, deduplicated: true });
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

  if (!members.some((m) => m.id === input.paidBy)) {
    return jsonError("INVALID_PAYER", "Selected payer is not a member of this trip");
  }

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
    const msg = err instanceof Error ? err.message : "Invalid participants";
    if (msg.startsWith("INELIGIBLE_MEMBER:")) {
      const name = msg.split(":")[1];
      return jsonError(
        "INELIGIBLE_PARTICIPANT",
        `${name} was not active on ${input.spentOn}. Only a Trip Admin can explicitly include them.`,
        403
      );
    }
    return jsonError("INVALID_PARTICIPANTS", msg);
  }

  const baseCurrency = String(tripRow.base_currency || "INR");
  let amountMinor: number;
  let origCurrency: string | null = null;
  let origAmountMinor: number | null = null;
  let fxRate = 1;

  if (
    input.origCurrency &&
    input.origCurrency.toUpperCase() !== baseCurrency.toUpperCase()
  ) {
    origCurrency = input.origCurrency.toUpperCase();
    fxRate = input.fxRate ?? 1;
    origAmountMinor = toMinorUnits(input.amountMajor, origCurrency);
    amountMinor = convertCurrencyToBaseMinor(
      origAmountMinor,
      fxRate,
      origCurrency,
      baseCurrency
    );
  } else {
    amountMinor = toMinorUnits(input.amountMajor, baseCurrency);
  }

  let computed;
  try {
    computed = computeAuthoritativeShares({
      expenseId,
      amountMinor,
      splitType: input.splitType,
      participantIds: resolution.participantIds,
      baseCurrency,
      exactAllocationsMajor: input.exactAllocationsMajor,
      percentAllocations: input.percentAllocations,
      shareWeights: input.shareWeights,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Split calculation failed";
    return jsonError("SPLIT_ERROR", msg);
  }

  const forcedSet = new Set(resolution.forcedIds);
  const now = new Date().toISOString();

  const tx = await db.transaction("write");
  try {
    await tx.execute({
      sql: `INSERT INTO expenses (
              id, trip_id, title, amount_minor, category, spent_on, paid_by,
              split_type, split_meta_json, is_fixed, fx_rate, orig_currency, orig_amount_minor,
              created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        expenseId,
        tripId,
        input.title,
        amountMinor,
        input.category,
        input.spentOn,
        input.paidBy,
        input.splitType,
        computed.splitMeta ? JSON.stringify(computed.splitMeta) : null,
        input.isFixed ? 1 : 0,
        fxRate,
        origCurrency,
        origAmountMinor,
        auth.member.id,
        now,
        now,
      ],
    });

    for (const [memberId, shareMinor] of Object.entries(computed.shares)) {
      await tx.execute({
        sql: `INSERT INTO expense_shares (expense_id, member_id, share_minor, forced)
              VALUES (?, ?, ?, ?)`,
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
    action: "expense_added",
    summary: `${auth.member.displayName} added "${input.title}"`,
  });

  broadcastTripUpdate({
    type: "expense_updated",
    tripId,
    actorName: auth.member.displayName,
    summary: `Added expense ${input.title}`,
    at: now,
  });

  return jsonOk({ expenseId, amountMinor, shares: computed.shares }, 201);
}
