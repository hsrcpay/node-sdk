import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";
import { PaymentMethodTypeSchema } from "../payment-methods/schemas";

/* ---------- responses ---------- */

/** Fee row of a config. `payment_provider_method_id: null` is the global row of the installment bucket. */
export const PaymentProviderConfigFeeSchema = z.looseObject({
  object: z.literal("payment_provider_config_fee"),
  id: z.string(),
  payment_provider_config_id: z.string(),
  payment_provider_method_id: z.string().nullable(),
  installment_count: z.number().nullable(),
  volume_fee: z.number(),
  fixed_fee_currency: z.string(),
  fixed_fee: z.number(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type PaymentProviderConfigFee = z.infer<typeof PaymentProviderConfigFeeSchema>;

export const PaymentProviderConfigRoutingRuleSchema = z.looseObject({
  object: z.literal("payment_provider_config_routing_rule"),
  id: z.string(),
  payment_provider_config_id: z.string(),
  /** Same shape as the request `conditions` (see `RoutingRuleConditionsSchema`). */
  conditions: z.unknown(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type PaymentProviderConfigRoutingRule = z.infer<typeof PaymentProviderConfigRoutingRuleSchema>;

/**
 * A merchant's integration with one provider.
 *
 * `credentials` are masked: a secret field comes back as `{ secret: true, set: boolean, hint: string | null }`,
 * the other fields as stored. The per-provider credential schema is not exposed, so the type stays open.
 */
export const PaymentProviderConfigSchema = z.looseObject({
  object: z.literal("payment_provider_config"),
  id: z.string(),
  account_id: z.string(),
  name: z.string(),
  payment_provider_id: z.string(),
  credentials: z.record(z.string(), z.unknown()),
  merchant_capabilities: z.unknown(),
  deleted: z.boolean(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  provider_identifier: z.string().optional(),
  /** URL to paste into the provider's dashboard. `null` when the provider sends no notifications. */
  webhook_url: z.string().nullable().optional(),
  fees: z.array(PaymentProviderConfigFeeSchema).optional(),
  routing_rules: z.array(PaymentProviderConfigRoutingRuleSchema).optional(),
});
export type PaymentProviderConfig = z.infer<typeof PaymentProviderConfigSchema>;

/** Returned by fee and rule deletes. */
export const DeleteAcknowledgementSchema = z.object({ deleted: z.literal(true) });
export type DeleteAcknowledgement = z.infer<typeof DeleteAcknowledgementSchema>;

/* ---------- request parameters ---------- */

export const PaymentProviderConfigMerchantCapabilitiesSchema = z.strictObject({
  /** `"*"` allows every currency, otherwise a list of currency codes. */
  allowed_currencies: z.union([z.literal("*"), z.array(z.string())]),
  /** `"*"` allows every method type, otherwise a list of method types. */
  allowed_payment_methods: z.union([z.literal("*"), z.array(PaymentMethodTypeSchema)]),
  three_d_secure_mode_allowed_for_cards: z.boolean().optional(),
  regular_mode_allowed_for_cards: z.boolean().optional(),
});
export type PaymentProviderConfigMerchantCapabilities = z.input<typeof PaymentProviderConfigMerchantCapabilitiesSchema>;

export const ListPaymentProviderConfigsParamsSchema = PageParamsSchema.extend({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
});
export type ListPaymentProviderConfigsParams = z.input<typeof ListPaymentProviderConfigsParamsSchema>;

/** Defaults applied to new methods of the config. Each field is optional and falls back to 0 or USD on the server. */
export const DefaultPaymentProviderConfigFeesSchema = z.strictObject({
  volume_fee: z.number().min(0).optional(),
  fixed_fee: z.number().min(0).optional(),
  fixed_fee_currency: CurrencySchema.optional(),
});

/**
 * `account_id` is a required query parameter on create: the API answers 400 without it, even with an API key.
 * Configs are not created in sandbox mode (sk_test_ keys answer 403).
 */
export const CreatePaymentProviderConfigParamsSchema = z.strictObject({
  account_id: IdSchema,
  /** Defaults to "unnamed provider config" on the server. */
  name: z.string().optional(),
  provider_identifier: z.string().min(1),
  /** Provider-specific secret map, encrypted at rest. Its fields depend on the provider. */
  credentials: z.record(z.string(), z.unknown()),
  merchant_capabilities: PaymentProviderConfigMerchantCapabilitiesSchema,
  default_fees: DefaultPaymentProviderConfigFeesSchema.optional(),
});
export type CreatePaymentProviderConfigParams = z.input<typeof CreatePaymentProviderConfigParamsSchema>;

/**
 * Partial update. Send only the credential fields that change: a left-out field keeps its stored value. A masked
 * value (`{ secret, set, hint }`) or an empty secret is refused with 422.
 */
export const UpdatePaymentProviderConfigParamsSchema = z.strictObject({
  name: z.string().optional(),
  merchant_capabilities: PaymentProviderConfigMerchantCapabilitiesSchema.optional(),
  credentials: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type UpdatePaymentProviderConfigParams = z.input<typeof UpdatePaymentProviderConfigParamsSchema>;

/** Fee row body. The API rejects a second global row (no method) per installment bucket. Sandbox keys answer 403. */
export const PaymentProviderConfigFeeInputSchema = z.strictObject({
  /** `null` is the standard (non-installment) bucket; otherwise an integer of at least 2. */
  installment_count: z.number().int().min(2).nullable().optional(),
  /** Must belong to the config's provider. `null` makes the row global. */
  payment_provider_method_id: z.string().nullable().optional(),
  volume_fee: z.number().min(0).optional(),
  fixed_fee_currency: CurrencySchema.optional(),
  fixed_fee: z.number().min(0).optional(),
});
export type PaymentProviderConfigFeeInput = z.input<typeof PaymentProviderConfigFeeInputSchema>;

export const UpdatePaymentProviderConfigFeeParamsSchema = PaymentProviderConfigFeeInputSchema.partial();
export type UpdatePaymentProviderConfigFeeParams = z.input<typeof UpdatePaymentProviderConfigFeeParamsSchema>;

/** Routing rule conditions. A rule with no condition matches every payment. */
export const RoutingRuleConditionsSchema = z.strictObject({
  currencies: z.array(CurrencySchema).optional(),
  payment_method_types: z.array(PaymentMethodTypeSchema).optional(),
  min_amount_minor: z.number().int().nonnegative().optional(),
  max_amount_minor: z.number().int().nonnegative().optional(),
});
export type RoutingRuleConditions = z.input<typeof RoutingRuleConditionsSchema>;

export const PaymentProviderConfigRoutingRuleParamsSchema = z.strictObject({
  conditions: RoutingRuleConditionsSchema,
});
export type PaymentProviderConfigRoutingRuleParams = z.input<typeof PaymentProviderConfigRoutingRuleParamsSchema>;
