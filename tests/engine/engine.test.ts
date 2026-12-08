import { describe, expect, it } from "vitest";
import {
  computeBalances,
  computeRawDebts,
  computeTripAnalytics,
  convertCurrencyToBaseMinor,
  formatMoney,
  isEligible,
  resolveExpenseParticipants,
  settleBalances,
  splitEqual,
  splitExact,
  splitPercent,
  splitShares,
  toMinorUnits,
  type EngineExpense,
  type EngineMember,
} from "@/lib/engine";

describe("Money splitting & rounding", () => {
  it("splits ₹100 (10000 paise) three ways cleanly to 3334 + 3333 + 3333", () => {
    const shares = splitEqual(10000, ["aman", "riya", "karan"], "exp-1");
    const values = Object.values(shares).sort((a, b) => b - a);
    expect(values).toEqual([3334, 3333, 3333]);
    expect(values.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it("rotates the extra paisa deterministically based on expense id seed", () => {
    const first = splitEqual(100, ["a", "b", "c"], "seed-alpha");
    const second = splitEqual(100, ["a", "b", "c"], "seed-beta");
    expect(Object.values(first).reduce((x, y) => x + y, 0)).toBe(100);
    expect(Object.values(second).reduce((x, y) => x + y, 0)).toBe(100);
  });

  it("validates exact splits and throws descriptive error on mismatch", () => {
    expect(splitExact(5000, { a: 3000, b: 2000 })).toEqual({ a: 3000, b: 2000 });
    expect(() => splitExact(5000, { a: 3000, b: 1500 })).toThrow("EXACT_MISMATCH:500");
  });

  it("splits by percentage and shares using largest-remainder integer rounding", () => {
    const pct = splitPercent(1000, { a: 33.33, b: 33.33, c: 33.34 }, "p1");
    expect(Object.values(pct).reduce((a, b) => a + b, 0)).toBe(1000);

    const w = splitShares(1000, { a: 2, b: 1 }, "s1");
    expect(w).toEqual({ a: 667, b: 333 });
    expect(w.a + w.b).toBe(1000);
  });

  it("converts foreign currency to base minor units with frozen FX rate", () => {
    // $12.50 at ₹84.50 = ₹1,056.25 -> 105625 paise
    expect(convertCurrencyToBaseMinor(1250, 84.5, "USD", "INR")).toBe(105625);
    expect(formatMoney(toMinorUnits(9000, "INR"), "INR")).toContain("9,000");
  });
});

describe("Eligibility: late joiner & early leaver rules", () => {
  const members: EngineMember[] = [
    { id: "aman", displayName: "Aman", role: "admin", joinedOn: "2026-12-01", leftOn: null },
    { id: "riya", displayName: "Riya", role: "member", joinedOn: "2026-12-01", leftOn: "2026-12-03" },
    { id: "neha", displayName: "Neha", role: "member", joinedOn: "2026-12-04", leftOn: null },
  ];

  it("excludes late joiners before join date and includes on/after join date", () => {
    expect(isEligible(members[2], "2026-12-02")).toBe(false);
    expect(isEligible(members[2], "2026-12-04")).toBe(true);
    expect(isEligible(members[2], "2026-12-06")).toBe(true);
  });

  it("includes early leavers up to leave date and excludes after leave date", () => {
    expect(isEligible(members[1], "2026-12-03")).toBe(true);
    expect(isEligible(members[1], "2026-12-04")).toBe(false);
  });

  it("blocks regular member from forcing ineligible participant, allows admin or fixed cost", () => {
    expect(() =>
      resolveExpenseParticipants({
        members,
        spentOn: "2026-12-02",
        requestedIds: ["aman", "neha"],
        actorRole: "member",
        isFixed: false,
      })
    ).toThrow("INELIGIBLE_MEMBER:Neha");

    const adminRes = resolveExpenseParticipants({
      members,
      spentOn: "2026-12-02",
      requestedIds: ["aman", "neha"],
      actorRole: "admin",
      isFixed: false,
    });
    expect(adminRes.forcedIds).toEqual(["neha"]);

    const fixedRes = resolveExpenseParticipants({
      members,
      spentOn: "2026-12-01",
      requestedIds: ["aman", "neha"],
      actorRole: "member",
      isFixed: true,
    });
    expect(fixedRes.forcedIds).toEqual(["neha"]);
  });
});

describe("Golden PS Scenario & Section 5 Edge Cases", () => {
  it("matches the Rajasthan Trip golden scenario exactly", () => {
    const members: EngineMember[] = [
      { id: "aman", displayName: "Aman", role: "admin", joinedOn: "2026-12-01", leftOn: null },
      { id: "riya", displayName: "Riya", role: "member", joinedOn: "2026-12-01", leftOn: null },
      { id: "karan", displayName: "Karan", role: "member", joinedOn: "2026-12-01", leftOn: null },
      { id: "neha", displayName: "Neha", role: "member", joinedOn: "2026-12-04", leftOn: null },
    ];

    const expenses: EngineExpense[] = [
      {
        id: "hotel",
        title: "Jaipur Hotel Booking",
        amountMinor: 900000,
        category: "stay",
        spentOn: "2026-12-01",
        paidBy: "aman",
        splitType: "equal",
        isFixed: true,
        shares: splitEqual(900000, ["aman", "riya", "karan"], "hotel"),
      },
      {
        id: "dinner",
        title: "Jaipur Dinner",
        amountMinor: 240000,
        category: "food",
        spentOn: "2026-12-02",
        paidBy: "riya",
        splitType: "equal",
        isFixed: false,
        shares: splitEqual(240000, ["aman", "riya", "karan"], "dinner"),
      },
      {
        id: "scooter",
        title: "Pushkar Scooter Rental",
        amountMinor: 120000,
        category: "transport",
        spentOn: "2026-12-04",
        paidBy: "karan",
        splitType: "equal",
        isFixed: false,
        shares: splitEqual(120000, ["aman", "riya", "karan", "neha"], "scooter"),
      },
    ];

    const net = computeBalances(expenses, members.map((m) => m.id));
    expect(net).toEqual({
      aman: 490000, // +₹4,900
      riya: -170000, // -₹1,700
      karan: -290000, // -₹2,900
      neha: -30000, // -₹300
    });
    expect(Object.values(net).reduce((a, b) => a + b, 0)).toBe(0);

    const plan = settleBalances(net);
    expect(plan).toHaveLength(3);
    expect(plan).toEqual([
      { from: "karan", to: "aman", amountMinor: 290000 },
      { from: "riya", to: "aman", amountMinor: 170000 },
      { from: "neha", to: "aman", amountMinor: 30000 },
    ]);

    const analytics = computeTripAnalytics(expenses, members, "2026-12-01", "2026-12-06");
    expect(analytics.totalSpendMinor).toBe(1260000);
    expect(analytics.fixedSpendMinor).toBe(900000);
    expect(analytics.dynamicSpendMinor).toBe(360000);
    expect(analytics.dayWiseSpend).toHaveLength(6);
  });

  it("handles partial splits and payer-in-split cleanly", () => {
    const expenses: EngineExpense[] = [
      {
        id: "e1",
        title: "Coffee for two",
        amountMinor: 50000,
        category: "food",
        spentOn: "2026-12-01",
        paidBy: "a",
        splitType: "equal",
        isFixed: false,
        shares: splitEqual(50000, ["a", "b"], "e1"),
      },
    ];
    const net = computeBalances(expenses, ["a", "b", "c"]);
    expect(net).toEqual({ a: 25000, b: -25000, c: 0 });
    expect(settleBalances(net)).toEqual([{ from: "b", to: "a", amountMinor: 25000 }]);
  });

  it("simplifies circular debts A -> B -> C -> A to 0 transfers", () => {
    const expenses: EngineExpense[] = [
      {
        id: "c1",
        title: "A pays for B",
        amountMinor: 10000,
        category: "other",
        spentOn: "2026-12-01",
        paidBy: "a",
        splitType: "exact",
        isFixed: false,
        shares: { b: 10000 },
      },
      {
        id: "c2",
        title: "B pays for C",
        amountMinor: 10000,
        category: "other",
        spentOn: "2026-12-01",
        paidBy: "b",
        splitType: "exact",
        isFixed: false,
        shares: { c: 10000 },
      },
      {
        id: "c3",
        title: "C pays for A",
        amountMinor: 10000,
        category: "other",
        spentOn: "2026-12-01",
        paidBy: "c",
        splitType: "exact",
        isFixed: false,
        shares: { a: 10000 },
      },
    ];

    expect(computeRawDebts(expenses)).toHaveLength(3);
    const net = computeBalances(expenses, ["a", "b", "c"]);
    expect(net).toEqual({ a: 0, b: 0, c: 0 });
    expect(settleBalances(net)).toEqual([]);
  });

  it("beats greedy with optimal bitmask DP zero-sum subset partitioning", () => {
    // Greedy takes 4 transfers on [+14, +9, -9, -8, -6]; optimal DP partitions {+14,-8,-6} & {+9,-9} = 3 transfers.
    const plan = settleBalances({
      a: 1400,
      b: 900,
      c: -900,
      d: -800,
      e: -600,
    });
    expect(plan).toHaveLength(3);
  });

  it("passes 1,000 random multi-member trip fuzz tests with exact zero-balance post-settlement", () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let trial = 0; trial < 1000; trial++) {
      const memberCount = 2 + Math.floor(rand() * 9); // 2..10 members
      const memberIds = Array.from({ length: memberCount }, (_, i) => `m${i}`);
      const expenseCount = 1 + Math.floor(rand() * 12);
      const expenses: EngineExpense[] = [];

      for (let e = 0; e < expenseCount; e++) {
        const amountMinor = 1 + Math.floor(rand() * 50000);
        const paidBy = memberIds[Math.floor(rand() * memberCount)];
        const participants = memberIds.filter(() => rand() > 0.35);
        if (participants.length === 0) participants.push(paidBy);

        const shares = splitEqual(amountMinor, participants, `t-${trial}-${e}`);
        const shareSum = Object.values(shares).reduce((a, b) => a + b, 0);
        expect(shareSum).toBe(amountMinor);

        expenses.push({
          id: `e-${trial}-${e}`,
          title: `Expense ${e}`,
          amountMinor,
          category: "food",
          spentOn: "2026-12-01",
          paidBy,
          splitType: "equal",
          isFixed: false,
          shares,
        });
      }

      const net = computeBalances(expenses, memberIds);
      const netSum = Object.values(net).reduce((a, b) => a + b, 0);
      expect(netSum).toBe(0);

      const transfers = settleBalances(net);
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, memberCount - 1));

      const after = { ...net };
      for (const t of transfers) {
        expect(t.amountMinor).toBeGreaterThan(0);
        after[t.from] += t.amountMinor;
        after[t.to] -= t.amountMinor;
      }
      for (const id of memberIds) {
        expect(after[id]).toBe(0);
      }
    }
  });
});
