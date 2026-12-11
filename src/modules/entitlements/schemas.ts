import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";
import { EntitlementValueResponseSchema, EntitlementValueSchema, FeatureSchema } from "../features/schemas";

/* ---------- enums ---------- */

export const EntitlementCheckCode = {
  NOT_ENTITLED: "not_entitled",
  LIMIT_REACHED: "limit_reached",
  RATE_LIMITED: "rate_limited",
  INSUFFICIENT_CREDITS: "insufficient_credits",
} as const;
export const EntitlementCheckCodeSchema = z.enum(EntitlementCheckCode);
export type EntitlementCheckCode = z.infer<typeof EntitlementCheckCodeSchema>;

export const EntitlementWarning = { OVERAGE: "overage", NEAR_LIMIT: "near_limit" } as const;
export const EntitlementWarningSchema = z.enum(EntitlementWarning);
export type EntitlementWarning = z.infer<typeof EntitlementWarningSchema>;

/** `add` combines with subscription entitlements, `replace` overrides them. */
export const EntitlementGrantMode = { ADD: "add", REPLACE: "replace" } as const;
export const EntitlementGrantModeSchema = z.enum(EntitlementGrantMode);
export type EntitlementGrantMode = z.infer<typeof EntitlementGrantModeSchema>;

export const EntitlementSourceType = { SUBSCRIPTION_ITEM: "subscription_item", GRANT: "grant" } as const;
export const EntitlementSourceTypeSchema = z.enum(EntitlementSourceType);
export type EntitlementSourceType = z.infer<typeof EntitlementSourceTypeSchema>;

export const CreditLedgerEntryType = { GRANT: "GRANT", CONSUME: "CONSUME", EXPIRE: "EXPIRE", ROLLOVER: "ROLLOVER", ADJUST: "ADJUST" } as const;
export const CreditLedgerEntryTypeSchema = z.enum(CreditLedgerEntryType);
export type CreditLedgerEntryType = z.infer<typeof CreditLedgerEntryTypeSchema>;

/* ---------- check ---------- */

export const EntitlementCheckResultSchema = z.looseObject({
  allowed: z.boolean(),
  /** Why the check was denied. Absent when allowed. */
  code: EntitlementCheckCodeSchema.optional(),
  effective: EntitlementValueResponseSchema.nullable(),
  /** Capacity: the caller's `current_usage`. Metered: real-time usage as a decimal string. Credit: balance as a decimal string. */
  usage: z.union([z.number(), z.string()]).nullable(),
  warning: EntitlementWarningSchema.optional(),
});
export type EntitlementCheckResult = z.infer<typeof EntitlementCheckResultSchema>;

/** Exactly one customer reference, `consume` needs `idempotency_key`. Both checks mirror the API. */
const hasValue = (value: unknown): boolean => value !== undefined && value !== null;

export const EntitlementCheckParamsSchema = z
  .strictObject({
    /** Sent as a query parameter. Defaults to the account of the API key. */
    account_id: IdSchema.optional(),
    customer_id: IdSchema.nullable().optional(),
    customer_external_reference: IdSchema.nullable().optional(),
    lookup_key: IdSchema,
    /** Defaults to 1. */
    quantity: z.number().int().positive().optional(),
    /** Capacity features only. Rejected by the API for metered features, which read their own usage. */
    current_usage: z.number().int().nonnegative().nullable().optional(),
    /** Records credit consumption when the check passes. */
    consume: z.boolean().optional(),
    /** Required when `consume` is true. Repeating the key replays the first result and debits once. */
    idempotency_key: z.string().min(1).max(255).nullable().optional(),
  })
  .refine((params) => hasValue(params.customer_id) !== hasValue(params.customer_external_reference), {
    message: "Provide exactly one of customer_id or customer_external_reference",
    path: ["customer_id"],
  })
  .refine((params) => params.consume !== true || hasValue(params.idempotency_key), {
    message: "idempotency_key is required when consume is true",
    path: ["idempotency_key"],
  });
export type EntitlementCheckParams = z.input<typeof EntitlementCheckParamsSchema>;

/* ---------- active entitlements ---------- */

export const ResolvedEntitlementSchema = z.looseObject({
  feature: FeatureSchema,
  effective: EntitlementValueResponseSchema,
  sources: z.array(
    z.looseObject({
      type: EntitlementSourceTypeSchema,
      id: z.string(),
      value: EntitlementValueResponseSchema,
    }),
  ),
});
export type ResolvedEntitlement = z.infer<typeof ResolvedEntitlementSchema>;

/** Only `account_id`. Used by the per-customer routes that take no other parameter. */
export const CustomerEntitlementScopeParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
});
export type CustomerEntitlementScopeParams = z.input<typeof CustomerEntitlementScopeParamsSchema>;

/* ---------- grants ---------- */

export const EntitlementGrantSchema = z.looseObject({
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string(),
  feature_id: z.string(),
  value: EntitlementValueResponseSchema,
  mode: EntitlementGrantModeSchema,
  reason: z.string().nullable(),
  starts_at: InstantSchema,
  /** Null: open-ended. A revoked grant keeps its row with `expires_at` set. */
  expires_at: InstantSchema.nullable(),
  created_by: z.string().nullable(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type EntitlementGrant = z.infer<typeof EntitlementGrantSchema>;

/** A `Date` is sent as its ISO string. */
const InstantInputSchema = z.union([z.string().refine((value) => !Number.isNaN(Date.parse(value)), "must be a valid date"), z.date()]);

export const ListEntitlementGrantsParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
});
export type ListEntitlementGrantsParams = z.input<typeof ListEntitlementGrantsParamsSchema>;

export const CreateEntitlementGrantParamsSchema = z
  .strictObject({
    /** Sent as a query parameter. Defaults to the account of the API key. */
    account_id: IdSchema.optional(),
    feature_id: IdSchema,
    value: EntitlementValueSchema,
    /** Defaults to `add`. */
    mode: EntitlementGrantModeSchema.optional(),
    reason: z.string().min(1).nullable().optional(),
    /** Defaults to now. */
    starts_at: InstantInputSchema.nullable().optional(),
    /** Defaults to open-ended. */
    expires_at: InstantInputSchema.nullable().optional(),
  })
  .refine(
    (params) =>
      !hasValue(params.starts_at) ||
      !hasValue(params.expires_at) ||
      new Date(params.expires_at as string | Date).getTime() > new Date(params.starts_at as string | Date).getTime(),
    { message: "expires_at must be after starts_at", path: ["expires_at"] },
  );
export type CreateEntitlementGrantParams = z.input<typeof CreateEntitlementGrantParamsSchema>;

/* ---------- credit ledger ---------- */

export const CreditLedgerEntrySchema = z.looseObject({
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string(),
  feature_id: z.string(),
  type: CreditLedgerEntryTypeSchema,
  /** Signed decimal string. Positive for grants, rollovers and positive adjustments; negative for consumption and expiry. */
  amount: z.string(),
  period_start: InstantSchema.nullable(),
  expires_at: InstantSchema.nullable(),
  source_type: z.string(),
  source_id: z.string().nullable(),
  idempotency_key: z.string(),
  created_at: InstantSchema,
});
export type CreditLedgerEntry = z.infer<typeof CreditLedgerEntrySchema>;

export const ListCreditLedgerParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
  /** Feature lookup key. */
  feature: IdSchema.optional(),
  /** Up to 100. Defaults to 10. */
  limit: z.number().int().positive().max(100).optional(),
});
export type ListCreditLedgerParams = z.input<typeof ListCreditLedgerParamsSchema>;

export const CreditAdjustmentSchema = z.looseObject({
  entries: z.array(
    z.object({
      id: z.string(),
      amount: z.string(),
      source_id: z.string().nullable(),
      idempotency_key: z.string(),
      created_at: InstantSchema,
    }),
  ),
  /** Balance after the adjustment, decimal string. */
  balance: z.string(),
  /** True when `idempotency_key` was already used and the first result is returned. */
  replayed: z.boolean(),
});
export type CreditAdjustment = z.infer<typeof CreditAdjustmentSchema>;

const SIGNED_DECIMAL = /^-?\d+(\.\d{1,9})?$/;

export const AdjustCreditLedgerParamsSchema = z.strictObject({
  /** Sent as a query parameter. Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  /** Feature lookup key. */
  feature: IdSchema,
  /**
   * Signed decimal string with at most 9 fractional digits. Negative draws on spendable lots. Never zero: the API
   * answers 400 `invalid_adjust_amount`, so a zero amount is rejected before the request.
   */
  amount: z
    .string()
    .regex(SIGNED_DECIMAL, "must be a signed decimal with at most 9 fractional digits")
    .refine((value) => /[1-9]/.test(value), "must be non-zero"),
  reason: z.string().trim().min(3).max(500),
  idempotency_key: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "uses letters, digits, '_' or '-' (1 to 64 characters)"),
});
export type AdjustCreditLedgerParams = z.input<typeof AdjustCreditLedgerParamsSchema>;
