import type { EngineExpense, MemberBalanceSummary } from "./types";

/**
 * Computes net balances in integer minor units for all expenses.
 * net[m] = totalPaid[m] - totalConsumed[m].
 * A payer who is also in the split automatically nets their own share out.
 * Invariant: sum of all values in returned map is strictly 0.
 */
export function computeBalances(
  expenses: Pick<EngineExpense, "amountMinor" | "paidBy" | "shares">[],
  memberIds: string[] = []
): Record<string, number> {
  const net: Record<string, number> = {};
  for (const id of memberIds) {
    net[id] = 0;
  }

  for (const expense of expenses) {
    net[expense.paidBy] = (net[expense.paidBy] ?? 0) + expense.amountMinor;
    let shareSum = 0;
    for (const [memberId, shareMinor] of Object.entries(expense.shares)) {
      net[memberId] = (net[memberId] ?? 0) - shareMinor;
      shareSum += shareMinor;
    }
    if (shareSum !== expense.amountMinor) {
      throw new Error("EXPENSE_SHARE_INVARIANT_VIOLATION");
    }
  }

  return net;
}

/**
 * Computes detailed paid, consumed, and net minor-unit totals per member.
 */
export function computeMemberSummaries(
  expenses: Pick<EngineExpense, "amountMinor" | "paidBy" | "shares">[],
  memberIds: string[]
): MemberBalanceSummary[] {
  const paid = new Map<string, number>();
  const consumed = new Map<string, number>();

  for (const id of memberIds) {
    paid.set(id, 0);
    consumed.set(id, 0);
  }

  for (const expense of expenses) {
    paid.set(expense.paidBy, (paid.get(expense.paidBy) ?? 0) + expense.amountMinor);
    for (const [memberId, shareMinor] of Object.entries(expense.shares)) {
      consumed.set(memberId, (consumed.get(memberId) ?? 0) + shareMinor);
    }
  }

  const allIds = Array.from(new Set([...memberIds, ...paid.keys(), ...consumed.keys()]));
  return allIds.map((memberId) => {
    const paidMinor = paid.get(memberId) ?? 0;
    const consumedMinor = consumed.get(memberId) ?? 0;
    return {
      memberId,
      paidMinor,
      consumedMinor,
      netMinor: paidMinor - consumedMinor,
    };
  });
}
