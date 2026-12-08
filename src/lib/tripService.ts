import crypto from "node:crypto";
import {
  computeBalances,
  computeRawDebts,
  computeTripAnalytics,
  settleBalances,
  type EngineExpense,
  type EngineMember,
  type ExpenseCategory,
  type SplitType,
  type Transfer,
  type TravelMode,
  type TripAnalytics,
} from "@/lib/engine";
import { ensureDbReady } from "@/lib/db/client";

export interface TripRecord {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  joinCode: string;
  status: "open" | "closed";
  plannedBudgetMinor: number | null;
  closedAt: string | null;
  version: number;
  createdAt: string;
}

export interface MemberView extends EngineMember {
  tripId: string;
  upiId: string | null;
  joinedAt: string;
  version: number;
}

export interface StopGuide {
  estimatedTravelFromPrev: string;
  bestTimeToVisit: string;
  placesToVisit: string[];
  localFood: string[];
  quickTip: string;
  source: "gemini" | "curated";
}

export interface StopView {
  id: string;
  tripId: string;
  position: string;
  name: string;
  lat: number | null;
  lng: number | null;
  arriveAt: string | null;
  departAt: string | null;
  stayMinutes: number | null;
  notes: string | null;
  modeToNext: TravelMode;
  aiGuide: StopGuide | null;
  version: number;
  updatedAt: string;
}

export interface ExpenseView extends EngineExpense {
  tripId: string;
  splitMeta: Record<string, number> | null;
  forcedMemberIds: string[];
  fxRate: number;
  origCurrency: string | null;
  origAmountMinor: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementPaymentView extends Transfer {
  id: string;
  isPaid: boolean;
  paidAt: string | null;
}

export interface ActivityItem {
  id: number;
  actorName: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface TripSnapshot {
  trip: TripRecord;
  currentMember: MemberView | null;
  members: MemberView[];
  stops: StopView[];
  expenses: ExpenseView[];
  balances: Record<string, number>;
  rawDebts: Transfer[];
  settlement: SettlementPaymentView[];
  analytics: TripAnalytics;
  activity: ActivityItem[];
}

export function makeJoinCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

export async function logActivity(params: {
  tripId: string;
  actorMemberId: string | null;
  actorName: string;
  action: string;
  summary: string;
  payload?: unknown;
}): Promise<void> {
  const db = await ensureDbReady();
  await db.execute({
    sql: `INSERT INTO activity_log (trip_id, actor_member_id, actor_name, action, summary, payload_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      params.tripId,
      params.actorMemberId,
      params.actorName,
      params.action,
      params.summary,
      params.payload ? JSON.stringify(params.payload) : null,
      new Date().toISOString(),
    ],
  });
}

export async function resolveCurrentMember(
  tripId: string,
  sessionToken: string | null
): Promise<MemberView | null> {
  if (!sessionToken) return null;
  const db = await ensureDbReady();
  const res = await db.execute({
    sql: `SELECT * FROM members WHERE trip_id = ? AND session_token = ? LIMIT 1`,
    args: [tripId, sessionToken],
  });
  if (res.rows[0]) {
    return mapMemberRow(res.rows[0]);
  }
  return null;
}

export async function getTripSnapshot(
  tripId: string,
  sessionToken: string | null
): Promise<TripSnapshot | null> {
  const db = await ensureDbReady();
  const tripRes = await db.execute({
    sql: `SELECT * FROM trips WHERE id = ?`,
    args: [tripId],
  });
  const tripRow = tripRes.rows[0];
  if (!tripRow) return null;

  const trip: TripRecord = {
    id: String(tripRow.id),
    name: String(tripRow.name),
    origin: String(tripRow.origin),
    destination: String(tripRow.destination),
    startDate: String(tripRow.start_date),
    endDate: String(tripRow.end_date),
    baseCurrency: String(tripRow.base_currency),
    joinCode: String(tripRow.join_code),
    status: String(tripRow.status) === "closed" ? "closed" : "open",
    plannedBudgetMinor:
      tripRow.planned_budget_minor !== null ? Number(tripRow.planned_budget_minor) : null,
    closedAt: tripRow.closed_at ? String(tripRow.closed_at) : null,
    version: Number(tripRow.version),
    createdAt: String(tripRow.created_at),
  };

  const [membersRes, stopsRes, expensesRes, sharesRes, paymentsRes, activityRes] =
    await Promise.all([
      db.execute({
        sql: `SELECT * FROM members WHERE trip_id = ? ORDER BY joined_at ASC`,
        args: [tripId],
      }),
      db.execute({
        sql: `SELECT * FROM stops WHERE trip_id = ? ORDER BY position COLLATE BINARY ASC, id ASC`,
        args: [tripId],
      }),
      db.execute({
        sql: `SELECT * FROM expenses WHERE trip_id = ? AND deleted_at IS NULL ORDER BY spent_on DESC, created_at DESC`,
        args: [tripId],
      }),
      db.execute({
        sql: `SELECT es.* FROM expense_shares es
              JOIN expenses e ON e.id = es.expense_id
              WHERE e.trip_id = ? AND e.deleted_at IS NULL`,
        args: [tripId],
      }),
      db.execute({
        sql: `SELECT * FROM settlement_payments WHERE trip_id = ?`,
        args: [tripId],
      }),
      db.execute({
        sql: `SELECT * FROM activity_log WHERE trip_id = ? ORDER BY id DESC LIMIT 40`,
        args: [tripId],
      }),
    ]);

  const members = membersRes.rows.map(mapMemberRow);
  const currentMember = await resolveCurrentMember(tripId, sessionToken);

  const stops: StopView[] = stopsRes.rows.map((r) => ({
    id: String(r.id),
    tripId: String(r.trip_id),
    position: String(r.position),
    name: String(r.name),
    lat: r.lat !== null ? Number(r.lat) : null,
    lng: r.lng !== null ? Number(r.lng) : null,
    arriveAt: r.arrive_at ? String(r.arrive_at) : null,
    departAt: r.depart_at ? String(r.depart_at) : null,
    stayMinutes: r.stay_minutes !== null ? Number(r.stay_minutes) : null,
    notes: r.notes ? String(r.notes) : null,
    modeToNext: (r.mode_to_next ? String(r.mode_to_next) : "car") as TravelMode,
    aiGuide: r.ai_guide_json ? (JSON.parse(String(r.ai_guide_json)) as StopGuide) : null,
    version: Number(r.version),
    updatedAt: String(r.updated_at),
  }));

  const sharesByExpense = new Map<
    string,
    { shares: Record<string, number>; forcedIds: string[] }
  >();
  for (const r of sharesRes.rows) {
    const expId = String(r.expense_id);
    const entry = sharesByExpense.get(expId) ?? { shares: {}, forcedIds: [] };
    const mId = String(r.member_id);
    entry.shares[mId] = Number(r.share_minor);
    if (Number(r.forced) === 1) {
      entry.forcedIds.push(mId);
    }
    sharesByExpense.set(expId, entry);
  }

  const expenses: ExpenseView[] = expensesRes.rows.map((r) => {
    const expId = String(r.id);
    const shareBundle = sharesByExpense.get(expId) ?? { shares: {}, forcedIds: [] };
    return {
      id: expId,
      tripId: String(r.trip_id),
      title: String(r.title),
      amountMinor: Number(r.amount_minor),
      category: String(r.category) as ExpenseCategory,
      spentOn: String(r.spent_on),
      paidBy: String(r.paid_by),
      splitType: String(r.split_type) as SplitType,
      splitMeta: r.split_meta_json
        ? (JSON.parse(String(r.split_meta_json)) as Record<string, number>)
        : null,
      isFixed: Number(r.is_fixed) === 1,
      shares: shareBundle.shares,
      forcedMemberIds: shareBundle.forcedIds,
      fxRate: Number(r.fx_rate ?? 1),
      origCurrency: r.orig_currency ? String(r.orig_currency) : null,
      origAmountMinor: r.orig_amount_minor !== null ? Number(r.orig_amount_minor) : null,
      version: Number(r.version),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });

  const memberIds = members.map((m) => m.id);
  const balances = computeBalances(expenses, memberIds);
  const rawDebts = computeRawDebts(expenses);
  const optimalTransfers = settleBalances(balances);

  const paidMap = new Map<string, { isPaid: boolean; paidAt: string | null }>();
  for (const r of paymentsRes.rows) {
    paidMap.set(`${r.from_member_id}:${r.to_member_id}:${r.amount_minor}`, {
      isPaid: Number(r.is_paid) === 1,
      paidAt: r.paid_at ? String(r.paid_at) : null,
    });
  }

  const settlement: SettlementPaymentView[] = optimalTransfers.map((t) => {
    const key = `${t.from}:${t.to}:${t.amountMinor}`;
    const paymentState = paidMap.get(key);
    return {
      id: `${tripId}:${t.from}:${t.to}`,
      from: t.from,
      to: t.to,
      amountMinor: t.amountMinor,
      isPaid: paymentState?.isPaid ?? false,
      paidAt: paymentState?.paidAt ?? null,
    };
  });

  const analytics = computeTripAnalytics(expenses, members, trip.startDate, trip.endDate);

  const activity: ActivityItem[] = activityRes.rows.map((r) => ({
    id: Number(r.id),
    actorName: String(r.actor_name),
    action: String(r.action),
    summary: String(r.summary),
    createdAt: String(r.created_at),
  }));

  return {
    trip,
    currentMember,
    members,
    stops,
    expenses,
    balances,
    rawDebts,
    settlement,
    analytics,
    activity,
  };
}

function mapMemberRow(r: Record<string, unknown>): MemberView {
  return {
    id: String(r.id),
    tripId: String(r.trip_id),
    displayName: String(r.display_name),
    upiId: r.upi_id ? String(r.upi_id) : null,
    role: String(r.role) === "admin" ? "admin" : "member",
    joinedAt: String(r.joined_at),
    joinedOn: String(r.joined_on),
    leftOn: r.left_on ? String(r.left_on) : null,
    version: Number(r.version),
  };
}