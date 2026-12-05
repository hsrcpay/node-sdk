import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, MetadataSchema, PageParamsSchema } from "../../core/schemas";

/* ---------- enums ---------- */

export const CustomerCreditTransactionType = { ISSUE: "ISSUE", APPLY: "APPLY", ADJUST: "ADJUST" } as const;
export const CustomerCreditTransactionTypeSchema = z.enum(CustomerCreditTransactionType);
export type CustomerCreditTransactionType = z.infer<typeof CustomerCreditTransactionTypeSchema>;

export const CustomerCreditReason = {
  PRORATION_DOWNGRADE: "PRORATION_DOWNGRADE",
  PRORATION_CANCELLATION: "PRORATION_CANCELLATION",
  MANUAL: "MANUAL",
  INVOICE_APPLY: "INVOICE_APPLY",
} as const;
export const CustomerCreditReasonSchema = z.enum(CustomerCreditReason);
export type CustomerCreditReason = z.infer<typeof CustomerCreditReasonSchema>;

/* ---------- responses ---------- */

/** Currency balance of a customer. `amount` is an integer string in minor units. */
export const CustomerCreditBalanceSchema = z.looseObject({
  id: z.string(),
  customer_id: z.string(),
  currency: CurrencySchema,
  amount: z.string(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type CustomerCreditBalance = z.infer<typeof CustomerCreditBalanceSchema>;

export const CustomerCreditTransactionSchema = z.looseObject({
  id: z.string(),
  customer_id: z.string(),
  credit_balance_id: z.string(),
  currency: CurrencySchema,
  /** Integer string in minor units. Positive for ISSUE, signed for ADJUST, negative for APPLY. */
  amount: z.string(),
  type: CustomerCreditTransactionTypeSchema,
  reason: CustomerCreditReasonSchema.nullable(),
  subscription_change_id: z.string().nullable(),
  invoice_id: z.string().nullable(),
  invoice_line_item_id: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  created_at: InstantSchema,
});
export type CustomerCreditTransaction = z.infer<typeof CustomerCreditTransactionSchema>;

/* ---------- request parameters ---------- */

/**
 * Amounts are integers in minor units of the currency. A JS number or an integer string is accepted; the API
 * parses both as an exact integer.
 */
const POSITIVE_INTEGER_TEXT = /^[1-9]\d*$/;
const NON_NEGATIVE_INTEGER_TEXT = /^(0|[1-9]\d*)$/;
const SIGNED_INTEGER_TEXT = /^-?[1-9]\d*$/;

const IssueAmountSchema = z.union([z.number().int().positive(), z.string().regex(POSITIVE_INTEGER_TEXT, "must be a positive integer")]);
const ApplyAmountSchema = z.union([
  z.number().int().nonnegative(),
  z.string().regex(NON_NEGATIVE_INTEGER_TEXT, "must be a non-negative integer"),
]);
const AdjustAmountSchema = z.union([
  z.number().int().refine((value) => value !== 0, "must be non-zero"),
  z.string().regex(SIGNED_INTEGER_TEXT, "must be a non-zero integer"),
]);

/**
 * Customer credit routes read no `account_id`: the customer id already identifies the account. Only the
 * balance and transaction lists take parameters.
 */
export const CustomerCreditBalanceParamsSchema = z.strictObject({
  currency: CurrencySchema.optional(),
});
export type CustomerCreditBalanceParams = z.input<typeof CustomerCreditBalanceParamsSchema>;

export const ListCustomerCreditTransactionsParamsSchema = PageParamsSchema.extend({
  currency: CurrencySchema.optional(),
  type: CustomerCreditTransactionTypeSchema.optional(),
});
export type ListCustomerCreditTransactionsParams = z.input<typeof ListCustomerCreditTransactionsParamsSchema>;

/** Grants credit from a manual or proration flow. The amount must be positive. */
export const IssueCustomerCreditParamsSchema = z.strictObject({
  currency: CurrencySchema,
  amount: IssueAmountSchema,
  reason: CustomerCreditReasonSchema,
  subscription_change_id: IdSchema.nullable().optional(),
  metadata: MetadataSchema.optional(),
});
export type IssueCustomerCreditParams = z.input<typeof IssueCustomerCreditParamsSchema>;

/** Applies available credit to a draft invoice of the customer. `max_amount` caps the applied amount. */
export const ApplyCustomerCreditParamsSchema = z.strictObject({
  invoice_id: IdSchema,
  max_amount: ApplyAmountSchema.optional(),
});
export type ApplyCustomerCreditParams = z.input<typeof ApplyCustomerCreditParamsSchema>;

/** Manual correction up or down. The amount must be non-zero and must not overdraw the balance. */
export const AdjustCustomerCreditParamsSchema = z.strictObject({
  currency: CurrencySchema,
  amount: AdjustAmountSchema,
  /** Defaults to `MANUAL`. */
  reason: CustomerCreditReasonSchema.optional(),
  metadata: MetadataSchema.optional(),
});
export type AdjustCustomerCreditParams = z.input<typeof AdjustCustomerCreditParamsSchema>;
