import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

/* ---------- enums ---------- */

export const FeatureType = { BOOLEAN: "boolean", CONFIG: "config", CAPACITY: "capacity", METERED: "metered", RATE: "rate", CREDIT: "credit" } as const;
export const FeatureTypeSchema = z.enum(FeatureType);
export type FeatureType = z.infer<typeof FeatureTypeSchema>;

export const FeatureStatus = { ACTIVE: "active", ARCHIVED: "archived" } as const;
export const FeatureStatusSchema = z.enum(FeatureStatus);
export type FeatureStatus = z.infer<typeof FeatureStatusSchema>;

/** How several sources of one feature merge. The first allowed value for each type is the default. */
export const FeatureAggregation = { ANY: "any", PRIORITY: "priority", UNION: "union", MAX: "max", MIN: "min", SUM: "sum" } as const;
export const FeatureAggregationSchema = z.enum(FeatureAggregation);
export type FeatureAggregation = z.infer<typeof FeatureAggregationSchema>;

/** Value shape of a `config` feature. */
export const FeatureConfigKind = { STRING: "string", NUMBER: "number", BOOLEAN: "boolean", STRING_LIST: "string_list" } as const;
export const FeatureConfigKindSchema = z.enum(FeatureConfigKind);
export type FeatureConfigKind = z.infer<typeof FeatureConfigKindSchema>;

export const EntitlementPeriod = { DAY: "day", WEEK: "week", MONTH: "month" } as const;
export const EntitlementPeriodSchema = z.enum(EntitlementPeriod);
export type EntitlementPeriod = z.infer<typeof EntitlementPeriodSchema>;

export const MeteredOnExceed = { BLOCK: "block", BILL: "bill", NOTIFY: "notify" } as const;
export const MeteredOnExceedSchema = z.enum(MeteredOnExceed);
export type MeteredOnExceed = z.infer<typeof MeteredOnExceedSchema>;

export const RateWindow = { SECOND: "second", MINUTE: "minute", HOUR: "hour", DAY: "day" } as const;
export const RateWindowSchema = z.enum(RateWindow);
export type RateWindow = z.infer<typeof RateWindowSchema>;

export const CreditGrant = { ONCE: "once", PER_PERIOD: "per_period" } as const;
export const CreditGrantSchema = z.enum(CreditGrant);
export type CreditGrant = z.infer<typeof CreditGrantSchema>;

/* ---------- entitlement value ---------- */

/** Non-negative decimal text with at most 9 fractional digits. Credit amounts, metered limits and thresholds. */
const DecimalTextSchema = z.string().regex(/^\d+(\.\d{1,9})?$/, "must be a non-negative decimal with at most 9 fractional digits");

const CapacityLimitSchema = z.union([z.number().int().nonnegative(), z.literal("unlimited")]);

/** Builds the value union with strict objects for requests and loose objects for responses. */
const entitlementValue = (object: typeof z.strictObject | typeof z.looseObject) =>
  z.discriminatedUnion("type", [
    object({ type: z.literal("boolean") }),
    object({ type: z.literal("config"), value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]) }),
    object({ type: z.literal("capacity"), limit: CapacityLimitSchema, per_unit: z.boolean().optional() }),
    object({
      type: z.literal("metered"),
      limit: z.union([z.literal("unlimited"), DecimalTextSchema]),
      period: EntitlementPeriodSchema,
      on_exceed: MeteredOnExceedSchema,
      overage_price_id: IdSchema.optional(),
      warn_at: z.array(DecimalTextSchema).optional(),
      per_unit: z.boolean().optional(),
    }),
    object({
      type: z.literal("rate"),
      limit: z.number().int().positive(),
      window: RateWindowSchema,
      burst: z.number().int().nonnegative().optional(),
    }),
    object({
      type: z.literal("credit"),
      amount: DecimalTextSchema,
      grant: CreditGrantSchema,
      period: EntitlementPeriodSchema.optional(),
      rollover: object({ enabled: z.boolean(), max: DecimalTextSchema.optional() }).optional(),
      expires_after_days: z.number().int().positive().optional(),
      per_unit: z.boolean().optional(),
    }),
  ]);

/**
 * Typed value of a product feature or an entitlement grant, as sent. The `type` tag must match the feature type; the
 * API checks that. Credit amounts, metered limits and thresholds are decimal strings, never JSON numbers.
 */
export const EntitlementValueSchema = entitlementValue(z.strictObject);
export type EntitlementValue = z.input<typeof EntitlementValueSchema>;

/** The same value as the API returns it. Unknown fields are kept, so a newer API does not break parsing. */
export const EntitlementValueResponseSchema = entitlementValue(z.looseObject);
export type EntitlementValueResponse = z.infer<typeof EntitlementValueResponseSchema>;

/* ---------- responses ---------- */

export const FeatureAllowedValueSchema = z.union([z.string(), z.number(), z.boolean()]);

export const FeatureSchema = z.looseObject({
  id: z.string(),
  account_id: z.string(),
  lookup_key: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  type: FeatureTypeSchema,
  aggregation: FeatureAggregationSchema,
  config_kind: FeatureConfigKindSchema.nullable(),
  allowed_values: z.array(FeatureAllowedValueSchema).nullable(),
  unit_label: z.string().nullable(),
  meter_id: z.string().nullable(),
  status: FeatureStatusSchema,
  metadata: z.record(z.string(), z.unknown()),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type Feature = z.infer<typeof FeatureSchema>;

/* ---------- request parameters ---------- */

/** Same rule as the API: lowercase letters, digits, `_`, `.` or `-`, starting with a letter or digit. */
const LookupKeySchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9][a-z0-9_.-]*$/, "uses lowercase letters, digits, '_', '.' or '-'");

/** Only `account_id`. Used by the routes that address one feature by id. */
export const FeatureScopeParamsSchema = z.strictObject({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
});
export type FeatureScopeParams = z.input<typeof FeatureScopeParamsSchema>;

export const CreateFeatureParamsSchema = z.strictObject({
  /** Sent as a query parameter. Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  lookup_key: LookupKeySchema,
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  /** Fixed after creation. */
  type: FeatureTypeSchema,
  /** Defaults to the first aggregation allowed for `type`. */
  aggregation: FeatureAggregationSchema.optional(),
  /** Required for `config` features, otherwise null. */
  config_kind: FeatureConfigKindSchema.nullable().optional(),
  allowed_values: z.array(FeatureAllowedValueSchema).nullable().optional(),
  /** Required for `capacity` and `credit` features. */
  unit_label: z.string().min(1).nullable().optional(),
  /** Required for `metered` and `credit` features; must reference an active meter of the account. */
  meter_id: IdSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type CreateFeatureParams = z.input<typeof CreateFeatureParamsSchema>;

export const ListFeaturesParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
  lookup_key: IdSchema.optional(),
  type: FeatureTypeSchema.optional(),
  /** Archived features are listed only with `archived`. */
  status: FeatureStatusSchema.optional(),
});
export type ListFeaturesParams = z.input<typeof ListFeaturesParamsSchema>;

/**
 * `type` and `meter_id` are fixed after creation. They are accepted only with the stored value; a different value
 * is refused by the API with 400 `immutable_field`.
 */
export const UpdateFeatureParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
  name: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  aggregation: FeatureAggregationSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  type: FeatureTypeSchema.optional(),
  meter_id: IdSchema.nullable().optional(),
});
export type UpdateFeatureParams = z.input<typeof UpdateFeatureParamsSchema>;
