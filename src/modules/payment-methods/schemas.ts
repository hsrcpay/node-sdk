import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

export const PaymentMethodCategory = { CARD: "CARD", BANK: "BANK", WALLET: "WALLET", UNKNOWN: "UNKNOWN" } as const;
export const PaymentMethodCategorySchema = z.enum(PaymentMethodCategory);
export type PaymentMethodCategory = z.infer<typeof PaymentMethodCategorySchema>;

export const PaymentMethodType = {
  CREDIT_CARD: "CREDIT_CARD",
  DEBIT_CARD: "DEBIT_CARD",
  PREPAID_CARD: "PREPAID_CARD",
  ACH_DEBIT: "ACH_DEBIT",
  SEPA_DEBIT: "SEPA_DEBIT",
  BANK_TRANSFER: "BANK_TRANSFER",
  PAPARA: "PAPARA",
  PAYPAL: "PAYPAL",
  CASHAPP: "CASHAPP",
  GPAY: "GPAY",
  APPLE_PAY: "APPLE_PAY",
  ALIPAY: "ALIPAY",
  WECHAT_PAY: "WECHAT_PAY",
  UNKNOWN: "UNKNOWN",
} as const;
export const PaymentMethodTypeSchema = z.enum(PaymentMethodType);
export type PaymentMethodType = z.infer<typeof PaymentMethodTypeSchema>;

export const PaymentMethodNetwork = {
  VISA: "VISA",
  MASTERCARD: "MASTERCARD",
  TROY: "TROY",
  AMEX: "AMEX",
  DISCOVER: "DISCOVER",
  MAESTRO: "MAESTRO",
  UNIONPAY: "UNIONPAY",
  DINERS: "DINERS",
  JCB: "JCB",
  UNKNOWN: "UNKNOWN",
} as const;
export const PaymentMethodNetworkSchema = z.enum(PaymentMethodNetwork);
export type PaymentMethodNetwork = z.infer<typeof PaymentMethodNetworkSchema>;

export const PaymentMethodStatus = { ACTIVE: "ACTIVE", INACTIVE: "INACTIVE" } as const;
export const PaymentMethodStatusSchema = z.enum(PaymentMethodStatus);
export type PaymentMethodStatus = z.infer<typeof PaymentMethodStatusSchema>;

/* ---------- responses ---------- */

/** Result of the last attempt to save the method for the customer. */
export const PaymentMethodSavePreferenceSchema = z.looseObject({
  requested: z.boolean().optional(),
  affected: z.boolean().optional(),
  planned: z.boolean().optional(),
  failed: z.boolean().optional(),
  error: z.string().optional(),
});
export type PaymentMethodSavePreference = z.infer<typeof PaymentMethodSavePreferenceSchema>;

/** Tokenized method metadata. The PAN and CVV are never returned. */
export const PaymentMethodSchema = z.looseObject({
  object: z.literal("payment_method"),
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string().nullable(),
  category: PaymentMethodCategorySchema,
  type: PaymentMethodTypeSchema,
  network: PaymentMethodNetworkSchema,
  status: PaymentMethodStatusSchema,
  is_guest: z.boolean(),
  issuer: z.string().nullable(),
  iin: z.number().int().nullable(),
  brand: z.string().nullable(),
  country: z.string().nullable(),
  last4: z.string().nullable().optional(),
  exp_month: z.number().int().nullable().optional(),
  exp_year: z.number().int().nullable().optional(),
  holder_name_masked: z.string().nullable().optional(),
  save_preference: PaymentMethodSavePreferenceSchema.optional(),
  fingerprint: z.string().nullable(),
  second_fingerprint: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  deleted: z.boolean(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

/* ---------- request parameters ---------- */

export const ListPaymentMethodsParamsSchema = PageParamsSchema.extend({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  /** Only methods attached to this customer. */
  customer_id: IdSchema.optional(),
});
export type ListPaymentMethodsParams = z.input<typeof ListPaymentMethodsParamsSchema>;

/** Only an active, non-guest method can be attached, and only to a non-guest customer of the same account. */
export const AttachPaymentMethodParamsSchema = z.strictObject({
  customer_id: IdSchema,
});
export type AttachPaymentMethodParams = z.input<typeof AttachPaymentMethodParamsSchema>;
