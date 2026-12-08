const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND"]);

/**
 * Returns the number of decimal places for a currency code (2 by default, 0 for JPY/KRW/VND).
 */
export function currencyDecimals(currency: string = "INR"): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2;
}

/**
 * Converts a major currency amount (e.g., 125.50 INR) into exact integer minor units (12550 paise).
 */
export function toMinorUnits(amountMajor: number, currency: string = "INR"): number {
  if (!Number.isFinite(amountMajor)) {
    throw new Error("INVALID_AMOUNT");
  }
  const factor = 10 ** currencyDecimals(currency);
  return Math.round(amountMajor * factor);
}

/**
 * Converts integer minor units back to major units for display or export.
 */
export function fromMinorUnits(amountMinor: number, currency: string = "INR"): number {
  const factor = 10 ** currencyDecimals(currency);
  return amountMinor / factor;
}

/**
 * Formats integer minor units as a localized currency string.
 */
export function formatMoney(amountMinor: number, currency: string = "INR"): string {
  const code = currency.toUpperCase();
  const decimals = currencyDecimals(code);
  const major = fromMinorUnits(amountMinor, code);
  const locale = code === "INR" ? "en-IN" : "en-US";
  const hasFraction = decimals > 0 && Math.abs(amountMinor % 100) !== 0;

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: hasFraction ? decimals : 0,
      maximumFractionDigits: decimals,
    }).format(major);
  } catch {
    return `${code} ${major.toFixed(decimals)}`;
  }
}

/**
 * Deterministic 32-bit FNV-1a hash used to rotate remainder paise fairly across members.
 */
export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Splits an integer minor-unit total equally among participants.
 * Uses deterministic rotating remainder so shares always sum strictly to totalMinor.
 */
export function splitEqual(
  totalMinor: number,
  participantIds: string[],
  seed: number | string = 0
): Record<string, number> {
  assertValidPositiveInt(totalMinor, "INVALID_TOTAL");
  if (participantIds.length === 0) {
    throw new Error("NO_PARTICIPANTS");
  }
  const uniqueIds = Array.from(new Set(participantIds)).sort();
  const n = uniqueIds.length;
  const base = Math.floor(totalMinor / n);
  const remainder = totalMinor - base * n;
  const numericSeed = typeof seed === "string" ? hashSeed(seed) : Math.abs(Math.trunc(seed));

  const out: Record<string, number> = {};
  for (const id of uniqueIds) {
    out[id] = base;
  }
  for (let k = 0; k < remainder; k++) {
    const idx = (numericSeed + k) % n;
    out[uniqueIds[idx]] += 1;
  }
  return out;
}

/**
 * Validates and returns exact integer minor-unit allocations per participant.
 */
export function splitExact(
  totalMinor: number,
  allocations: Record<string, number>
): Record<string, number> {
  assertValidPositiveInt(totalMinor, "INVALID_TOTAL");
  const entries = Object.entries(allocations).filter(([, v]) => v > 0);
  if (entries.length === 0) {
    throw new Error("NO_PARTICIPANTS");
  }
  const out: Record<string, number> = {};
  let sum = 0;
  for (const [id, val] of Object.entries(allocations)) {
    if (!Number.isInteger(val) || val < 0) {
      throw new Error(`INVALID_SHARE:${id}`);
    }
    if (val > 0) {
      out[id] = val;
      sum += val;
    }
  }
  if (sum !== totalMinor) {
    throw new Error(`EXACT_MISMATCH:${totalMinor - sum}`);
  }
  return out;
}

/**
 * Distributes an integer total using largest-remainder allocation over arbitrary positive weights.
 * Shared helper for both percentage splits and share-weight splits.
 */
function splitByWeights(
  totalMinor: number,
  weights: Record<string, number>,
  seed: number | string = 0
): Record<string, number> {
  assertValidPositiveInt(totalMinor, "INVALID_TOTAL");
  const entries = Object.entries(weights)
    .filter(([, w]) => w > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (entries.length === 0) {
    throw new Error("NO_PARTICIPANTS");
  }

  let totalWeight = 0;
  for (const [id, w] of entries) {
    if (!Number.isFinite(w) || w < 0) {
      throw new Error(`INVALID_WEIGHT:${id}`);
    }
    totalWeight += w;
  }
  if (totalWeight <= 0) {
    throw new Error("ZERO_TOTAL_WEIGHT");
  }

  const numericSeed = typeof seed === "string" ? hashSeed(seed) : Math.abs(Math.trunc(seed));
  const items = entries.map(([id, w], idx) => {
    const exactNumerator = totalMinor * w;
    const floorVal = Math.floor(exactNumerator / totalWeight);
    const remNumerator = exactNumerator - floorVal * totalWeight;
    return { id, floorVal, remNumerator, tieOrder: (idx + numericSeed) % entries.length };
  });

  let allocated = 0;
  const out: Record<string, number> = {};
  for (const item of items) {
    out[item.id] = item.floorVal;
    allocated += item.floorVal;
  }

  const leftover = totalMinor - allocated;
  items.sort((a, b) => {
    if (b.remNumerator !== a.remNumerator) return b.remNumerator - a.remNumerator;
    return a.tieOrder - b.tieOrder;
  });

  for (let i = 0; i < leftover; i++) {
    out[items[i % items.length].id] += 1;
  }
  return out;
}

/**
 * Splits an integer total according to percentage shares summing to 100 (within 0.01% tolerance).
 */
export function splitPercent(
  totalMinor: number,
  percents: Record<string, number>,
  seed: number | string = 0
): Record<string, number> {
  const sum = Object.values(percents).reduce((acc, p) => acc + p, 0);
  if (Math.abs(sum - 100) > 0.01) {
    throw new Error(`PERCENT_MISMATCH:${(100 - sum).toFixed(2)}`);
  }
  const scaledWeights: Record<string, number> = {};
  for (const [id, p] of Object.entries(percents)) {
    if (!Number.isFinite(p) || p < 0) {
      throw new Error(`INVALID_PERCENT:${id}`);
    }
    scaledWeights[id] = Math.round(p * 100);
  }
  return splitByWeights(totalMinor, scaledWeights, seed);
}

/**
 * Splits an integer total according to relative integer or decimal share weights (e.g. 2x, 1x).
 */
export function splitShares(
  totalMinor: number,
  shares: Record<string, number>,
  seed: number | string = 0
): Record<string, number> {
  return splitByWeights(totalMinor, shares, seed);
}

/**
 * Converts a foreign-currency minor amount into base-currency minor units using a frozen FX rate.
 */
export function convertCurrencyToBaseMinor(
  origAmountMinor: number,
  fxRate: number,
  origCurrency: string = "USD",
  baseCurrency: string = "INR"
): number {
  assertValidPositiveInt(origAmountMinor, "INVALID_AMOUNT");
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw new Error("INVALID_FX_RATE");
  }
  const origMajor = fromMinorUnits(origAmountMinor, origCurrency);
  return toMinorUnits(origMajor * fxRate, baseCurrency);
}

function assertValidPositiveInt(value: number, errorCode: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(errorCode);
  }
}
