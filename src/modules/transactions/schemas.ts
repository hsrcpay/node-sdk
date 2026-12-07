import { z } from "zod";
import { InstantSchema } from "../../core/schemas";
import { PaymentSchema, PaymentStatus, PreferredMethodKindSchema } from "../payments/schemas";

/** Same values as `PaymentStatus`. */
export const TransactionPaymentStatus = PaymentStatus;
export const TransactionPaymentStatusSchema = z.enum(TransactionPaymentStatus);
export type TransactionPaymentStatus = z.infer<typeof TransactionPaymentStatusSchema>;

/* ---------- responses ---------- */

/** The full payment, the same shape as `payments.retrieve` returns. */
export const TransactionPaymentSchema = PaymentSchema;
export type TransactionPayment = z.infer<typeof TransactionPaymentSchema>;

/** Payment method as a transaction shows it: kind, method key and display fields; never card data. */
export const TransactionPaymentMethodSchema = z.looseObject({
  object: z.literal("payment_method"),
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string().nullable(),
  kind: PreferredMethodKindSchema,
  /** For example `card:visa`. */
  method_key: z.string(),
  display_brand: z.string().nullable(),
  display_suffix: z.string().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  is_guest: z.boolean(),
  country: z.string().nullable(),
  /** Kind-specific public details (card brand and expiry, wallet brand, crypto asset ...). */
  details: z.record(z.string(), z.unknown()),
  save_preference: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()),
  deleted: z.boolean(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type TransactionPaymentMethod = z.infer<typeof TransactionPaymentMethodSchema>;

/** Provider config as a transaction shows it: identity and state only, never credentials. */
export const TransactionPaymentProviderConfigSchema = z.looseObject({
  object: z.literal("payment_provider_config"),
  id: z.string(),
  account_id: z.string(),
  name: z.string(),
  provider_identifier: z.string(),
  status: z.string(),
  deleted: z.boolean(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type TransactionPaymentProviderConfig = z.infer<typeof TransactionPaymentProviderConfigSchema>;

export const TransactionPaymentProviderSchema = z.looseObject({
  object: z.literal("payment_provider"),
  identifier: z.string(),
  name: z.string(),
});
export type TransactionPaymentProvider = z.infer<typeof TransactionPaymentProviderSchema>;

/** Payment context: the payment and the methods, configs and providers used by its charge attempts. */
export const TransactionSchema = z.looseObject({
  payment: TransactionPaymentSchema,
  payment_methods: z.array(TransactionPaymentMethodSchema),
  payment_provider_configs: z.array(TransactionPaymentProviderConfigSchema),
  payment_providers: z.array(TransactionPaymentProviderSchema),
});
export type Transaction = z.infer<typeof TransactionSchema>;
