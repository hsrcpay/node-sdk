import { z } from "zod";
import { CurrencySchema, InstantSchema } from "../../core/schemas";
import { PaymentMethodSchema } from "../payment-methods/schemas";
import { PaymentProviderConfigSchema } from "../payment-provider-configs/schemas";
import { PaymentProviderSchema } from "../payment-providers/schemas";

export const TransactionPaymentStatus = {
  CREATED: "CREATED",
  REQUIRES_PAYMENT_METHOD: "REQUIRES_PAYMENT_METHOD",
  REQUIRES_ACTION: "REQUIRES_ACTION",
  PROCESSING: "PROCESSING",
  SUCCEEDED: "SUCCEEDED",
  AUTHORIZED: "AUTHORIZED",
  CANCELED: "CANCELED",
  REFUNDED: "REFUNDED",
  EXPIRED: "EXPIRED",
} as const;
export const TransactionPaymentStatusSchema = z.enum(TransactionPaymentStatus);
export type TransactionPaymentStatus = z.infer<typeof TransactionPaymentStatusSchema>;

/* ---------- responses ---------- */

export const TransactionPaymentSchema = z.looseObject({
  object: z.literal("payment"),
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string().nullable(),
  amount: z.number(),
  currency: CurrencySchema,
  status: TransactionPaymentStatusSchema,
  metadata: z.record(z.string(), z.unknown()),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  checkout_session_id: z.string().nullable(),
  installments: z.number().nullable(),
  routing_origin: z.string().nullable(),
  charges: z.array(z.record(z.string(), z.unknown())).optional(),
});
export type TransactionPayment = z.infer<typeof TransactionPaymentSchema>;

/**
 * Payment method as seen by a transaction. Its fingerprints may be absent and `save_preference` is untyped here,
 * unlike the standalone payment method.
 */
export const TransactionPaymentMethodSchema = PaymentMethodSchema.extend({
  fingerprint: z.string().nullable().optional(),
  second_fingerprint: z.string().nullable().optional(),
  save_preference: z.record(z.string(), z.unknown()).optional(),
});
export type TransactionPaymentMethod = z.infer<typeof TransactionPaymentMethodSchema>;

/** Payment context: the payment and the methods, configs and providers used by its charge attempts. */
export const TransactionSchema = z.looseObject({
  payment: TransactionPaymentSchema,
  payment_methods: z.array(TransactionPaymentMethodSchema),
  payment_provider_configs: z.array(PaymentProviderConfigSchema),
  payment_providers: z.array(PaymentProviderSchema),
});
export type Transaction = z.infer<typeof TransactionSchema>;
