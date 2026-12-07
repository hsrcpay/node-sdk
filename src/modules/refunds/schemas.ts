import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

export const RefundReason = {
  DEFAULT: "DEFAULT",
  CUSTOMER_REQUEST: "CUSTOMER_REQUEST",
  RESTOCK: "RESTOCK",
  FRAUD: "FRAUD",
  OTHER: "OTHER",
} as const;
export const RefundReasonSchema = z.enum(RefundReason);
export type RefundReason = z.infer<typeof RefundReasonSchema>;

/**
 * Known refund statuses. The API sends `status` as a plain string, so the schema keeps it a string; compare against
 * these values.
 */
export const RefundStatus = {
  CREATED: "CREATED",
  PROCESSING: "PROCESSING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
} as const;
export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];

/** Crypto refunds: where the funds go. `network` must match the payment's network. */
export const RefundDestinationSchema = z.looseObject({
  address: z.string(),
  network: z.string(),
  asset: z.string().optional(),
  /** Memo or destination tag. */
  memo: z.string().optional(),
});
export type RefundDestination = z.infer<typeof RefundDestinationSchema>;

export const RefundSchema = z.looseObject({
  object: z.literal("refund"),
  id: z.string(),
  charge_id: z.string(),
  /** One of `RefundStatus`. */
  status: z.string(),
  reason: z.string(),
  reason_other: z.string().nullable(),
  metadata: z.unknown(),
  amount: z.number(),
  currency: CurrencySchema,
  /** Crypto refunds: where the funds were sent; null otherwise. */
  destination: RefundDestinationSchema.nullable(),
  /** Crypto refunds: decimal string in the asset's own units; null otherwise. */
  asset_amount: z.string().nullable(),
  /** Crypto refunds: presentment units per asset unit, decimal string; null otherwise. */
  rate: z.string().nullable(),
  provider_quote_id: z.string().nullable(),
  /** True when the refund returns only the overpaid part of a crypto payment. */
  overpay_return: z.boolean(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type Refund = z.infer<typeof RefundSchema>;

export const ListRefundsParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
  payment_id: IdSchema.optional(),
  charge_id: IdSchema.optional(),
});
export type ListRefundsParams = z.input<typeof ListRefundsParamsSchema>;
