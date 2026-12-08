import type { EngineExpense, Transfer } from "./types";

/**
 * Computes raw unsimplified bilateral debts directly from expenses (before debt simplification).
 * Useful for showing users how many direct transfers existed prior to optimization.
 */
export function computeRawDebts(
  expenses: Pick<EngineExpense, "paidBy" | "shares">[]
): Transfer[] {
  const pairTotals = new Map<string, number>();

  for (const exp of expenses) {
    for (const [memberId, shareMinor] of Object.entries(exp.shares)) {
      if (memberId === exp.paidBy || shareMinor <= 0) continue;
      const key = `${memberId}->${exp.paidBy}`;
      pairTotals.set(key, (pairTotals.get(key) ?? 0) + shareMinor);
    }
  }

  const transfers: Transfer[] = [];
  for (const [key, amountMinor] of pairTotals.entries()) {
    const [from, to] = key.split("->");
    if (amountMinor > 0) {
      transfers.push({ from, to, amountMinor });
    }
  }

  return transfers.sort((a, b) => b.amountMinor - a.amountMinor);
}

/**
 * Computes the minimal-transaction settlement plan for a net-balance map.
 * Uses exact bitmask DP to maximize zero-sum subset partitions for n <= 16 non-zero balances
 * (achieving true theoretical minimum transfers), falling back to greedy matching for larger groups.
 */
export function settleBalances(net: Record<string, number>): Transfer[] {
  const nonZero = Object.entries(net)
    .filter(([, value]) => value !== 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (nonZero.length === 0) return [];

  const total = nonZero.reduce((acc, [, v]) => acc + v, 0);
  if (total !== 0) {
    throw new Error(`UNBALANCED_LEDGER:${total}`);
  }

  return nonZero.length <= 16 ? optimalSettle(nonZero) : greedySettle(nonZero);
}

function greedySettle(entries: [string, number][]): Transfer[] {
  const creditors = entries
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, amount: v }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

  const debtors = entries
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, amount: -v }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transferMinor = Math.min(debtors[i].amount, creditors[j].amount);
    if (transferMinor > 0) {
      transfers.push({
        from: debtors[i].id,
        to: creditors[j].id,
        amountMinor: transferMinor,
      });
    }
    debtors[i].amount -= transferMinor;
    creditors[j].amount -= transferMinor;
    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }

  return transfers;
}

function optimalSettle(entries: [string, number][]): Transfer[] {
  const n = entries.length;
  const N = 1 << n;
  const subsetSum = new Float64Array(N);
  const dp = new Int16Array(N);
  const lastChosen = new Int8Array(N);

  for (let mask = 1; mask < N; mask++) {
    const lowestBit = mask & -mask;
    const bitIndex = 31 - Math.clz32(lowestBit);
    subsetSum[mask] = subsetSum[mask ^ lowestBit] + entries[bitIndex][1];
  }

  for (let mask = 1; mask < N; mask++) {
    let best = -1;
    let bestIdx = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        const prev = dp[mask ^ (1 << i)];
        if (prev > best) {
          best = prev;
          bestIdx = i;
        }
      }
    }
    dp[mask] = best + (subsetSum[mask] === 0 ? 1 : 0);
    lastChosen[mask] = bestIdx;
  }

  const order: number[] = [];
  let curMask = N - 1;
  while (curMask > 0) {
    const idx = lastChosen[curMask];
    order.push(idx);
    curMask ^= 1 << idx;
  }
  order.reverse();

  const groups: number[][] = [];
  let currentGroup: number[] = [];
  let runningSum = 0;
  for (const idx of order) {
    currentGroup.push(idx);
    runningSum += entries[idx][1];
    if (runningSum === 0) {
      groups.push(currentGroup);
      currentGroup = [];
    }
  }

  return groups
    .flatMap((group) => greedySettle(group.map((idx) => entries[idx])))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}
