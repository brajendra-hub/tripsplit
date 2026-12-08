import { z } from "zod";

export const TravelModeSchema = z.enum([
  "car",
  "bus",
  "train",
  "flight",
  "bike",
  "walk",
]);

export const ExpenseCategorySchema = z.enum([
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
]);

export const SplitTypeSchema = z.enum(["equal", "exact", "percent", "shares"]);

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format");

export const CreateTripSchema = z.object({
  name: z.string().trim().min(2, "Trip name is too short").max(80),
  origin: z.string().trim().min(1, "Origin is required").max(80),
  destination: z.string().trim().min(1, "Destination is required").max(80),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  baseCurrency: z.string().trim().min(3).max(3).default("INR"),
  creatorName: z.string().trim().min(1, "Your name is required").max(50),
  creatorUpiId: z.string().trim().max(80).optional(),
  plannedBudgetMajor: z.number().nonnegative().optional(),
  initialTravelMode: TravelModeSchema.default("train"),
});

export const JoinTripSchema = z.object({
  joinCode: z.string().trim().min(4).max(12),
  displayName: z.string().trim().min(1, "Enter your display name").max(50),
  upiId: z.string().trim().max(80).optional(),
  joinedOn: IsoDateSchema.optional(),
});

export const UpdateMemberSchema = z.object({
  memberId: z.string().min(1),
  role: z.enum(["admin", "member"]).optional(),
  joinedOn: IsoDateSchema.optional(),
  leftOn: IsoDateSchema.nullable().optional(),
  upiId: z.string().trim().max(80).nullable().optional(),
});

export const CreateStopSchema = z.object({
  name: z.string().trim().min(1, "Stop name is required").max(80),
  afterStopId: z.string().nullable().optional(),
  beforeStopId: z.string().nullable().optional(),
  arriveAt: z.string().trim().max(40).nullable().optional(),
  departAt: z.string().trim().max(40).nullable().optional(),
  stayMinutes: z.number().int().min(0).max(60 * 24 * 60).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  modeToNext: TravelModeSchema.optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

export const UpdateStopSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(80).optional(),
  arriveAt: z.string().trim().max(40).nullable().optional(),
  departAt: z.string().trim().max(40).nullable().optional(),
  stayMinutes: z.number().int().min(0).max(60 * 24 * 60).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  modeToNext: TravelModeSchema.optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

export const ReorderStopSchema = z.object({
  stopId: z.string().min(1),
  afterStopId: z.string().nullable(),
  beforeStopId: z.string().nullable(),
  version: z.number().int().positive(),
});

export const UpsertExpenseSchema = z.object({
  id: z.string().uuid().optional(),
  version: z.number().int().positive().optional(),
  title: z.string().trim().min(1, "Title is required").max(100),
  amountMajor: z.number().positive("Amount must be greater than 0"),
  category: ExpenseCategorySchema,
  spentOn: IsoDateSchema,
  paidBy: z.string().min(1),
  splitType: SplitTypeSchema,
  participantIds: z.array(z.string().min(1)).min(1, "Select at least one person"),
  exactAllocationsMajor: z.record(z.string(), z.number().nonnegative()).optional(),
  percentAllocations: z.record(z.string(), z.number().nonnegative()).optional(),
  shareWeights: z.record(z.string(), z.number().nonnegative()).optional(),
  isFixed: z.boolean().default(false),
  allowForceInclude: z.boolean().default(true),
  origCurrency: z.string().trim().min(3).max(3).optional(),
  fxRate: z.number().positive().optional(),
});
