import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

/** Whether a config takes payments. Routing skips a disabled config. */
export const PaymentProviderConfigStatus = { ACTIVE: "active", DISABLED: "disabled" } as const;
export const PaymentProviderConfigStatusSchema = z.enum(PaymentProviderConfigStatus);
export type PaymentProviderConfigStatus = z.infer<typeof PaymentProviderConfigStatusSchema>;

/** Where a card was issued, relative to the account. */
export const FeeRuleCardOrigin = { DOMESTIC: "domestic", INTERNATIONAL: "international" } as const;
export const FeeRuleCardOriginSchema = z.enum(FeeRuleCardOrigin);
export type FeeRuleCardOrigin = z.infer<typeof FeeRuleCardOriginSchema>;

/** How a routing rule picks among its configs. */
export const PaymentProviderConfigRoutingStrategy = { ORDERED: "ordered", CHEAPEST: "cheapest", WEIGHTED: "weighted" } as const;
export const PaymentProviderConfigRoutingStrategySchema = z.enum(PaymentProviderConfigRoutingStrategy);
export type PaymentProviderConfigRoutingStrategy = z.infer<typeof PaymentProviderConfigRoutingStrategySchema>;

/* ---------- responses ---------- */

/**
 * What a provider charges for the payments a rule matches: `percent_bps` plus `fixed_minor`. The match (method key,
 * installments, card origin, currency) is unique per config; a `null` match field matches anything.
 */
export const PaymentProviderConfigFeeRuleSchema = z.looseObject({
  object: z.literal("payment_provider_config_fee_rule"),
  id: z.string(),
  payment_provider_config_id: z.string(),
  /** For example `card:visa`. `null` matches any method. */
  method_key: z.string().nullable(),
  /** `null` is a single payment. */
  installments: z.number().nullable(),
  /** `null` matches any origin. */
  card_origin: FeeRuleCardOriginSchema.nullable(),
  /** Payment currency. `null` matches any currency. */
  currency: CurrencySchema.nullable(),
  /** Basis points: 290 is 2.90%. */
  percent_bps: z.number(),
  /** Minor units of `fixed_currency`, as a decimal string. */
  fixed_minor: z.string(),
  fixed_currency: CurrencySchema,
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type PaymentProviderConfigFeeRule = z.infer<typeof PaymentProviderConfigFeeRuleSchema>;

/** A fee rule as the `feeRules` calls return it: the rule plus readable labels. */
export const PaymentProviderConfigFeeRuleViewSchema = PaymentProviderConfigFeeRuleSchema.extend({
  /** "Any method" when `method_key` is `null`. */
  method_label: z.string(),
  /** A `PaymentProviderMethodKind` value; `null` when `method_key` is `null`. */
  method_kind: z.string().nullable(),
  /** "Single payment" or "N installments". */
  installments_label: z.string(),
  /** `percent_bps` as a decimal string with two digits, for example `2.90`. */
  percent: z.string(),
});
export type PaymentProviderConfigFeeRuleView = z.infer<typeof PaymentProviderConfigFeeRuleViewSchema>;

/** One method a fee rule of the config can match. */
export const PaymentProviderConfigFeeRuleMethodOptionSchema = z.looseObject({
  method_key: z.string(),
  label: z.string(),
  /** A `PaymentProviderMethodKind` value. */
  kind: z.string(),
  supports_installments: z.boolean(),
  installment_counts: z.array(z.number()),
  /** Whether `card_origin` applies to the method. */
  card_origin_applicable: z.boolean(),
});
export type PaymentProviderConfigFeeRuleMethodOption = z.infer<typeof PaymentProviderConfigFeeRuleMethodOptionSchema>;

/** What a fee rule of the config can match. */
export const PaymentProviderConfigFeeRuleOptionsSchema = z.looseObject({
  object: z.literal("payment_provider_config_fee_rule_options"),
  /** The methods the config allows. */
  methods: z.array(PaymentProviderConfigFeeRuleMethodOptionSchema),
  supports_installments: z.boolean(),
  card_origins: z.array(FeeRuleCardOriginSchema),
  currencies: z.array(CurrencySchema),
  /** Allowed range of `percent_bps`. */
  percent_bps: z.looseObject({ min: z.number(), max: z.number() }),
});
export type PaymentProviderConfigFeeRuleOptions = z.infer<typeof PaymentProviderConfigFeeRuleOptionsSchema>;

/** Something in a config that the current provider definition no longer accepts. */
export const PaymentProviderConfigDefinitionIssueSchema = z.looseObject({
  /** For example `credentials.api_key`. */
  path: z.string(),
  code: z.string(),
  message: z.string(),
});
export type PaymentProviderConfigDefinitionIssue = z.infer<typeof PaymentProviderConfigDefinitionIssueSchema>;

/**
 * A connection of the account to one provider of the catalog.
 *
 * `credentials` are masked: a secret field comes back as `{ secret: true, set: boolean, hint: string | null }`,
 * the other fields as stored. Their keys depend on the provider (`credentials_fields` of the catalog entry).
 */
export const PaymentProviderConfigSchema = z.looseObject({
  object: z.literal("payment_provider_config"),
  id: z.string(),
  account_id: z.string(),
  name: z.string(),
  /** Identifier of the provider in the catalog (`paymentProviders.retrieve`). */
  provider_identifier: z.string(),
  status: PaymentProviderConfigStatusSchema,
  /** URL to paste into the provider's dashboard. `null` when the provider sends no notifications. */
  webhook_url: z.string().nullable(),
  credentials: z.record(z.string(), z.unknown()),
  /** Non-secret provider settings. */
  options: z.record(z.string(), z.unknown()),
  /** The methods the merchant contract allows, a subset of the provider `capabilities`. Amounts are decimal strings. */
  allowed_capabilities: z.array(z.unknown()),
  /** Hash of the provider definition the config was last written against. */
  definition_hash_at_write: z.string(),
  /** Empty when the config is valid against the current provider definition. */
  definition_issues: z.array(PaymentProviderConfigDefinitionIssueSchema),
  metadata: z.record(z.string(), z.unknown()),
  deleted: z.boolean(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  /** Present on `retrieve`, without labels. */
  fee_rules: z.array(PaymentProviderConfigFeeRuleSchema).optional(),
});
export type PaymentProviderConfig = z.infer<typeof PaymentProviderConfigSchema>;

/** A routing rule of the active policy that lists the config. */
export const PaymentProviderConfigRoutingReferenceSchema = z.looseObject({
  policy_id: z.string(),
  policy_version: z.number().int(),
  rule_id: z.string(),
  priority: z.number().int(),
  /** 1-based position of the config in the rule's config list. */
  position: z.number().int(),
  strategy: PaymentProviderConfigRoutingStrategySchema,
});
export type PaymentProviderConfigRoutingReference = z.infer<typeof PaymentProviderConfigRoutingReferenceSchema>;

/** Where the active routing policy uses a config. */
export const PaymentProviderConfigRoutingSchema = z.looseObject({
  config_id: z.string(),
  /** The active routing policy; `null` when the account has none. */
  policy: z.looseObject({ id: z.string(), version: z.number().int() }).nullable(),
  /** `false` when no rule of the active policy lists the config. */
  referenced: z.boolean(),
  references: z.array(PaymentProviderConfigRoutingReferenceSchema),
});
export type PaymentProviderConfigRouting = z.infer<typeof PaymentProviderConfigRoutingSchema>;

/* ---------- request parameters ---------- */

export const ListPaymentProviderConfigsParamsSchema = PageParamsSchema.extend({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
});
export type ListPaymentProviderConfigsParams = z.input<typeof ListPaymentProviderConfigsParamsSchema>;

/**
 * The methods the merchant contract allows: a subset of the provider `capabilities`. There is no wildcard; to allow
 * everything, send the provider's whole list. `suggested_allowed_capabilities` of the catalog entry is a good start.
 */
const AllowedCapabilitiesSchema = z.array(z.record(z.string(), z.unknown()));

/**
 * `account_id` is a required query parameter on create: the API answers 400 without it, even with an API key.
 * Configs are written in live mode only: sandbox keys (`sk_test_`) get 403.
 */
export const CreatePaymentProviderConfigParamsSchema = z.strictObject({
  account_id: IdSchema,
  /** Defaults to "unnamed provider config" on the server. */
  name: z.string().optional(),
  /** Identifier of a provider in the catalog (`paymentProviders.list`). */
  provider_identifier: z.string(),
  status: PaymentProviderConfigStatusSchema.optional(),
  /** Secrets of the provider, validated against its `credentials_schema`. Stored encrypted. */
  credentials: z.record(z.string(), z.unknown()),
  /** Non-secret settings, validated against the provider's `options_schema`. */
  options: z.record(z.string(), z.unknown()).optional(),
  allowed_capabilities: AllowedCapabilitiesSchema,
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type CreatePaymentProviderConfigParams = z.input<typeof CreatePaymentProviderConfigParamsSchema>;

/**
 * Partial update; fields left out keep their value. Inside `credentials` and `options`, keys left out keep their
 * stored value. A masked value (`{ secret, set, hint }`) or an empty secret is refused with 422. Credentials, options
 * and capabilities are validated again together.
 */
export const UpdatePaymentProviderConfigParamsSchema = z.strictObject({
  name: z.string().optional(),
  status: PaymentProviderConfigStatusSchema.optional(),
  credentials: z.record(z.string(), z.unknown()).optional(),
  options: z.record(z.string(), z.unknown()).optional(),
  /** Replaces the whole list. */
  allowed_capabilities: AllowedCapabilitiesSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type UpdatePaymentProviderConfigParams = z.input<typeof UpdatePaymentProviderConfigParamsSchema>;

export const GetPaymentProviderConfigRoutingParamsSchema = z.strictObject({
  /** Account whose routing policy is read. Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
});
export type GetPaymentProviderConfigRoutingParams = z.input<typeof GetPaymentProviderConfigRoutingParamsSchema>;

/* ---------- fee rule parameters ---------- */

/** Minor units: a non-negative integer, or the same as a decimal string. */
const FixedMinorSchema = z.union([z.string().regex(/^\d+$/, "must be a non-negative integer"), z.number().int().min(0)]);

const feeRuleMatch = {
  /** A method key the config allows (see `feeRules.options`). `null` matches any method. */
  method_key: z.string().min(1).nullable().optional(),
  /** `null` is a single payment; otherwise 2 or more, for a method that offers that many installments. */
  installments: z.number().int().min(2).nullable().optional(),
  /** Card methods only. `null` matches any origin. */
  card_origin: FeeRuleCardOriginSchema.nullable().optional(),
  /** Payment currency. `null` matches any currency. */
  currency: CurrencySchema.nullable().optional(),
};

/** Basis points, 0 to 10000 (290 is 2.90%). */
const PercentBpsSchema = z.number().int().min(0).max(10_000);

/** Match fields left out are `null` (match anything). A match another rule already has fails with 409. */
export const CreatePaymentProviderConfigFeeRuleParamsSchema = z.strictObject({
  ...feeRuleMatch,
  percent_bps: PercentBpsSchema,
  fixed_minor: FixedMinorSchema,
  fixed_currency: CurrencySchema,
});
export type CreatePaymentProviderConfigFeeRuleParams = z.input<typeof CreatePaymentProviderConfigFeeRuleParamsSchema>;

/** Fields left out keep their value; `null` on a match field sets it to "any". */
export const UpdatePaymentProviderConfigFeeRuleParamsSchema = z.strictObject({
  ...feeRuleMatch,
  percent_bps: PercentBpsSchema.optional(),
  fixed_minor: FixedMinorSchema.optional(),
  fixed_currency: CurrencySchema.optional(),
});
export type UpdatePaymentProviderConfigFeeRuleParams = z.input<typeof UpdatePaymentProviderConfigFeeRuleParamsSchema>;
