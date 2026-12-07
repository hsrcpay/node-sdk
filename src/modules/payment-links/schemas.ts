import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";
import { CheckoutSessionSchema } from "../checkout-sessions/schemas";

export const PaymentLinkStatus = { ACTIVE: "ACTIVE", INACTIVE: "INACTIVE", ARCHIVED: "ARCHIVED", EXPIRED: "EXPIRED" } as const;
export const PaymentLinkStatusSchema = z.enum(PaymentLinkStatus);
export type PaymentLinkStatus = z.infer<typeof PaymentLinkStatusSchema>;

/** `EXPIRED` is set by the platform and cannot be written. */
export const PaymentLinkUpdatableStatus = {
  ACTIVE: PaymentLinkStatus.ACTIVE,
  INACTIVE: PaymentLinkStatus.INACTIVE,
  ARCHIVED: PaymentLinkStatus.ARCHIVED,
} as const;
export const PaymentLinkUpdatableStatusSchema = z.enum(PaymentLinkUpdatableStatus);
export type PaymentLinkUpdatableStatus = z.infer<typeof PaymentLinkUpdatableStatusSchema>;

export const PaymentLinkAmountMode = { FIXED: "FIXED", CUSTOMER_INPUT: "CUSTOMER_INPUT", LINE_ITEMS: "LINE_ITEMS" } as const;
export const PaymentLinkAmountModeSchema = z.enum(PaymentLinkAmountMode);
export type PaymentLinkAmountMode = z.infer<typeof PaymentLinkAmountModeSchema>;

export const PaymentLinkCollectAddress = { NONE: "NONE", BILLING: "BILLING", BOTH: "BOTH" } as const;
export const PaymentLinkCollectAddressSchema = z.enum(PaymentLinkCollectAddress);
export type PaymentLinkCollectAddress = z.infer<typeof PaymentLinkCollectAddressSchema>;

export const PaymentLinkAfterCompletionType = { HOSTED_PAGE: "HOSTED_PAGE", MESSAGE: "MESSAGE", REDIRECT: "REDIRECT" } as const;
export const PaymentLinkAfterCompletionTypeSchema = z.enum(PaymentLinkAfterCompletionType);
export type PaymentLinkAfterCompletionType = z.infer<typeof PaymentLinkAfterCompletionTypeSchema>;

export const PaymentLinkCustomFieldType = { TEXT: "TEXT", NUMBER: "NUMBER", DROPDOWN: "DROPDOWN", CHECKBOX: "CHECKBOX" } as const;
export const PaymentLinkCustomFieldTypeSchema = z.enum(PaymentLinkCustomFieldType);
export type PaymentLinkCustomFieldType = z.infer<typeof PaymentLinkCustomFieldTypeSchema>;

/* ---------- responses ---------- */

export const PaymentLinkLineItemSchema = z.looseObject({
  object: z.literal("payment_link_line_item"),
  id: z.string(),
  payment_link_id: z.string(),
  product_id: z.string().nullable().optional(),
  price_id: z.string().nullable().optional(),
  name: z.string(),
  description: z.string().nullable().optional(),
  /** Minor units. */
  unit_amount: z.number(),
  currency: CurrencySchema,
  quantity: z.number(),
  display_order: z.number(),
  created_at: InstantSchema,
});
export type PaymentLinkLineItem = z.infer<typeof PaymentLinkLineItemSchema>;

export const PaymentLinkCustomFieldSchema = z.looseObject({
  object: z.literal("payment_link_custom_field"),
  id: z.string(),
  payment_link_id: z.string(),
  key: z.string(),
  label: z.string(),
  type: PaymentLinkCustomFieldTypeSchema,
  required: z.boolean(),
  placeholder: z.string().nullable().optional(),
  display_order: z.number(),
});
export type PaymentLinkCustomField = z.infer<typeof PaymentLinkCustomFieldSchema>;

/** `line_items` and `custom_fields` are present only where the API loads them. */
export const PaymentLinkSchema = z.looseObject({
  object: z.literal("payment_link"),
  id: z.string(),
  account_id: z.string(),
  name: z.string(),
  status: PaymentLinkStatusSchema,
  currency: CurrencySchema,
  amount_mode: PaymentLinkAmountModeSchema,
  /** Minor units. */
  fixed_amount: z.number().nullable().optional(),
  customer_input_min: z.number().nullable().optional(),
  customer_input_max: z.number().nullable().optional(),
  customer_input_preset: z.number().nullable().optional(),
  collect_address: PaymentLinkCollectAddressSchema,
  collect_phone: z.boolean(),
  after_completion_type: PaymentLinkAfterCompletionTypeSchema,
  after_completion_url: z.string().nullable().optional(),
  after_completion_message: z.string().nullable().optional(),
  expires_at: InstantSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  line_items: z.array(PaymentLinkLineItemSchema).optional(),
  custom_fields: z.array(PaymentLinkCustomFieldSchema).optional(),
});
export type PaymentLink = z.infer<typeof PaymentLinkSchema>;

export const PaymentLinkStatsSchema = z.looseObject({
  object: z.literal("payment_link_stats"),
  payment_link_id: z.string(),
  total_payments: z.number().int().nonnegative(),
  successful_payments: z.number().int().nonnegative(),
  failed_payments: z.number().int().nonnegative(),
  pending_payments: z.number().int().nonnegative(),
  success_rate: z.number().nonnegative(),
  revenue_by_currency: z.array(z.object({ currency: z.string(), amount_minor: z.string() })),
  recent_payments: z.array(
    z.object({
      id: z.string(),
      amount_minor: z.string(),
      currency: z.string(),
      status: z.string(),
      checkout_session_id: z.string().nullable(),
      customer_label: z.string().nullable(),
      created_at: InstantSchema,
    }),
  ),
});
export type PaymentLinkStats = z.infer<typeof PaymentLinkStatsSchema>;

export const PaymentLinkOpenResultSchema = z.looseObject({
  checkout_session: CheckoutSessionSchema,
  redirect_url: z.string(),
});
export type PaymentLinkOpenResult = z.infer<typeof PaymentLinkOpenResultSchema>;

/* ---------- request parameters ---------- */

/**
 * Amounts are minor units in the SDK. The API reads them as decimal strings (for example `"1000"`), so the
 * SDK converts them before sending.
 */
const positiveAmount = z
  .number()
  .int()
  .positive()
  .transform((value) => value.toString());
const nonNegativeAmount = z
  .number()
  .int()
  .nonnegative()
  .transform((value) => value.toString());

const expiresAt = z.iso.datetime().nullable();

export const CreatePaymentLinkParamsSchema = z
  .strictObject({
    /** Defaults to the account of the API key, so omit it with an API key. Sent as a query parameter. */
    account_id: IdSchema.optional(),
    name: z.string().min(1).max(255),
    currency: CurrencySchema,
    amount_mode: PaymentLinkAmountModeSchema,
    fixed_amount: positiveAmount.optional(),
    customer_input_min: nonNegativeAmount.optional(),
    customer_input_max: positiveAmount.optional(),
    customer_input_preset: positiveAmount.optional(),
    collect_address: PaymentLinkCollectAddressSchema.optional(),
    collect_phone: z.boolean().optional(),
    after_completion_type: PaymentLinkAfterCompletionTypeSchema.optional(),
    after_completion_url: z.string().optional(),
    after_completion_message: z.string().optional(),
    expires_at: expiresAt.optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((value, ctx) => {
    const hasCustomerInput =
      value.customer_input_min !== undefined || value.customer_input_max !== undefined || value.customer_input_preset !== undefined;

    if (value.amount_mode === PaymentLinkAmountMode.FIXED) {
      if (value.fixed_amount === undefined) {
        ctx.addIssue({ code: "custom", path: ["fixed_amount"], message: "fixed_amount is required when amount_mode is FIXED" });
      }
      if (hasCustomerInput) {
        ctx.addIssue({ code: "custom", path: ["amount_mode"], message: "customer_input fields are not allowed when amount_mode is FIXED" });
      }
    }
    if (value.amount_mode === PaymentLinkAmountMode.CUSTOMER_INPUT) {
      if (value.fixed_amount !== undefined) {
        ctx.addIssue({ code: "custom", path: ["fixed_amount"], message: "fixed_amount is not allowed when amount_mode is CUSTOMER_INPUT" });
      }
      if (value.customer_input_min === undefined && value.customer_input_max === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["customer_input_min"],
          message: "at least one of customer_input_min or customer_input_max is required when amount_mode is CUSTOMER_INPUT",
        });
      }
    }
    if (value.amount_mode === PaymentLinkAmountMode.LINE_ITEMS && (value.fixed_amount !== undefined || hasCustomerInput)) {
      ctx.addIssue({ code: "custom", path: ["amount_mode"], message: "amount fields are not allowed when amount_mode is LINE_ITEMS" });
    }

    if (value.after_completion_type === PaymentLinkAfterCompletionType.REDIRECT && !value.after_completion_url?.trim()) {
      ctx.addIssue({ code: "custom", path: ["after_completion_url"], message: "after_completion_url is required when after_completion_type is REDIRECT" });
    }
    if (value.after_completion_type === PaymentLinkAfterCompletionType.MESSAGE && !value.after_completion_message?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["after_completion_message"],
        message: "after_completion_message is required when after_completion_type is MESSAGE",
      });
    }
  });
export type CreatePaymentLinkParams = z.input<typeof CreatePaymentLinkParamsSchema>;

/** Every field is optional; at least one must be given. Amounts follow the same rules as create. */
export const UpdatePaymentLinkParamsSchema = z
  .strictObject({
    name: z.string().min(1).max(255).optional(),
    status: PaymentLinkUpdatableStatusSchema.optional(),
    currency: CurrencySchema.optional(),
    amount_mode: PaymentLinkAmountModeSchema.optional(),
    fixed_amount: positiveAmount.optional(),
    customer_input_min: nonNegativeAmount.optional(),
    customer_input_max: positiveAmount.optional(),
    customer_input_preset: positiveAmount.optional(),
    collect_address: PaymentLinkCollectAddressSchema.optional(),
    collect_phone: z.boolean().optional(),
    after_completion_type: PaymentLinkAfterCompletionTypeSchema.optional(),
    after_completion_url: z.string().nullable().optional(),
    after_completion_message: z.string().nullable().optional(),
    expires_at: expiresAt.optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "must contain at least one field to update",
  });
export type UpdatePaymentLinkParams = z.input<typeof UpdatePaymentLinkParamsSchema>;

export const ListPaymentLinksParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
});
export type ListPaymentLinksParams = z.input<typeof ListPaymentLinksParamsSchema>;

export const OpenPaymentLinkParamsSchema = z.strictObject({
  /** Origin of the hosted checkout app. Optional when the platform sets it. */
  checkout_base_url: z.url().optional(),
});
export type OpenPaymentLinkParams = z.input<typeof OpenPaymentLinkParamsSchema>;
