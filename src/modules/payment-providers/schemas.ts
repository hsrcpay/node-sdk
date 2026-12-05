import { z } from "zod";
import { IdSchema, InstantSchema } from "../../core/schemas";
import { PaymentMethodCategorySchema, PaymentMethodNetworkSchema, PaymentMethodTypeSchema } from "../payment-methods/schemas";

export const PaymentProviderMethodTxnType = {
  TXN_PAY: "TXN_PAY",
  TXN_AUTH: "TXN_AUTH",
  TXN_CAPTURE: "TXN_CAPTURE",
  TXN_VOID: "TXN_VOID",
  TXN_REFUND: "TXN_REFUND",
  TXN_QUERY_PAYMENT: "TXN_QUERY_PAYMENT",
} as const;
export const PaymentProviderMethodTxnTypeSchema = z.enum(PaymentProviderMethodTxnType);
export type PaymentProviderMethodTxnType = z.infer<typeof PaymentProviderMethodTxnTypeSchema>;

/* ---------- responses ---------- */

export const PaymentProviderMethodTxnMappingSchema = z.looseObject({
  object: z.literal("payment_provider_method_txn_mapping"),
  payment_provider_method_id: z.string(),
  type: PaymentProviderMethodTxnTypeSchema,
  /** Provider-specific capability flags for this transaction type. */
  capabilities: z.unknown(),
});
export type PaymentProviderMethodTxnMapping = z.infer<typeof PaymentProviderMethodTxnMappingSchema>;

/** A method template a provider supports. Merchant configs are mounted on these templates. */
export const PaymentProviderMethodSchema = z.looseObject({
  object: z.literal("payment_provider_method"),
  id: z.string(),
  name: z.string(),
  category: PaymentMethodCategorySchema,
  type: PaymentMethodTypeSchema,
  network: PaymentMethodNetworkSchema,
  installments_supported: z.boolean(),
  payment_provider_id: z.string(),
  txn_mappings: z.array(PaymentProviderMethodTxnMappingSchema).optional(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type PaymentProviderMethod = z.infer<typeof PaymentProviderMethodSchema>;

/** A payment service provider (PSP) definition from the catalog. */
export const PaymentProviderSchema = z.looseObject({
  object: z.literal("payment_provider"),
  id: z.string(),
  name: z.string(),
  identifier: z.string(),
  schemas: z.record(z.string(), z.unknown()),
  country: z.string().nullable().optional(),
  is_global: z.boolean(),
  methods: z.array(PaymentProviderMethodSchema).optional(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;

/* ---------- request parameters ---------- */

/** `sandbox_mode` selects the sandbox registry slice. */
export const ListPaymentProvidersParamsSchema = z.strictObject({
  sandbox_mode: z.boolean().optional(),
});
export type ListPaymentProvidersParams = z.input<typeof ListPaymentProvidersParamsSchema>;

export const RetrievePaymentProviderMethodParamsSchema = z.strictObject({
  sandbox_mode: z.boolean().optional(),
});
export type RetrievePaymentProviderMethodParams = z.input<typeof RetrievePaymentProviderMethodParamsSchema>;

/** `account_id` is accepted by the API but not read by this route, so it is not offered here. */
export const ListPaymentProviderMethodsParamsSchema = z.strictObject({
  sandbox_mode: z.boolean().optional(),
  payment_provider_id: IdSchema.optional(),
  category: PaymentMethodCategorySchema.optional(),
  type: PaymentMethodTypeSchema.optional(),
});
export type ListPaymentProviderMethodsParams = z.input<typeof ListPaymentProviderMethodsParamsSchema>;
