import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

/* ---------- enums ---------- */

/** What a payment method is. The `details` object of a method has the shape of its kind. */
export const PaymentMethodKind = {
  CARD: "card",
  WALLET: "wallet",
  BANK_DEBIT: "bank_debit",
  BANK_TRANSFER: "bank_transfer",
  CRYPTO: "crypto",
} as const;
export const PaymentMethodKindSchema = z.enum(PaymentMethodKind);
export type PaymentMethodKind = z.infer<typeof PaymentMethodKindSchema>;

/** Card network, lowercase. */
export const CardNetwork = {
  VISA: "visa",
  MASTERCARD: "mastercard",
  TROY: "troy",
  AMEX: "amex",
  DISCOVER: "discover",
  MAESTRO: "maestro",
  UNIONPAY: "unionpay",
  DINERS: "diners",
  JCB: "jcb",
} as const;
export const CardNetworkSchema = z.enum(CardNetwork);
export type CardNetwork = z.infer<typeof CardNetworkSchema>;

export const CardFunding = { CREDIT: "credit", DEBIT: "debit", PREPAID: "prepaid" } as const;
export const CardFundingSchema = z.enum(CardFunding);
export type CardFunding = z.infer<typeof CardFundingSchema>;

export const WalletBrand = { CASH_APP_PAY: "cash_app_pay", PAPARA: "papara", PAYPAL: "paypal" } as const;
export const WalletBrandSchema = z.enum(WalletBrand);
export type WalletBrand = z.infer<typeof WalletBrandSchema>;

export const BankDebitScheme = { SEPA: "sepa", ACH: "ach" } as const;
export const BankDebitSchemeSchema = z.enum(BankDebitScheme);
export type BankDebitScheme = z.infer<typeof BankDebitSchemeSchema>;

export const BankTransferRail = { EFT: "eft", FAST: "fast", SWIFT: "swift" } as const;
export const BankTransferRailSchema = z.enum(BankTransferRail);
export type BankTransferRail = z.infer<typeof BankTransferRailSchema>;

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

/** Card details. Never a card number, CVV or vault reference. */
export const CardDetailsSchema = z.looseObject({
  /** Printed brand. Null while a provider-hosted card page has not reported it yet. */
  brand: CardNetworkSchema.nullable(),
  /** Every network that can process the card, printed brand first. Empty exactly when `brand` is null. */
  acceptance_networks: z.array(CardNetworkSchema),
  funding: CardFundingSchema.nullable(),
  issuer: z.string().nullable(),
  iin: z.number().int().nullable(),
  exp_month: z.number().int().nullable(),
  exp_year: z.number().int().nullable(),
  holder_name_masked: z.string().nullable(),
});
export type CardDetails = z.infer<typeof CardDetailsSchema>;

export const WalletDetailsSchema = z.looseObject({
  brand: WalletBrandSchema,
  /** Masked account handle, for example a masked cashtag. */
  masked_handle: z.string().nullable(),
});
export type WalletDetails = z.infer<typeof WalletDetailsSchema>;

export const BankDebitDetailsSchema = z.looseObject({
  scheme: BankDebitSchemeSchema,
  bank_name: z.string().nullable(),
  account_holder_masked: z.string().nullable(),
  /** Mandate reference at the provider, when the scheme uses one. */
  mandate_reference: z.string().nullable(),
});
export type BankDebitDetails = z.infer<typeof BankDebitDetailsSchema>;

export const BankTransferDetailsSchema = z.looseObject({
  rail: BankTransferRailSchema,
  bank_name: z.string().nullable(),
  account_holder_masked: z.string().nullable(),
});
export type BankTransferDetails = z.infer<typeof BankTransferDetailsSchema>;

export const CryptoDetailsSchema = z.looseObject({
  /** Lowercase asset, for example `usdc`. */
  asset: z.string(),
  /** Lowercase network, for example `solana`. */
  network: z.string(),
  payer_address: z.string().nullable(),
  refund_address: z.string().nullable(),
});
export type CryptoDetails = z.infer<typeof CryptoDetailsSchema>;

/** Kind-specific fields of a payment method. The shape follows the method's `kind`. */
export const PaymentMethodDetailsSchema = z.union([
  CardDetailsSchema,
  WalletDetailsSchema,
  BankDebitDetailsSchema,
  BankTransferDetailsSchema,
  CryptoDetailsSchema,
]);
export type PaymentMethodDetails = z.infer<typeof PaymentMethodDetailsSchema>;

/** Tokenized method data. The card number, CVV and vault reference are never returned. */
export const PaymentMethodSchema = z.looseObject({
  object: z.literal("payment_method"),
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string().nullable(),
  kind: PaymentMethodKindSchema,
  /** Stable method key: `card:visa`, `wallet:cash_app_pay`, `crypto:usdc@solana`, `bank_debit:sepa`. */
  method_key: z.string(),
  /** For example `visa`, `cash_app_pay` or `usdc`. */
  display_brand: z.string().nullable(),
  /** Card last 4, end of a masked handle or of a wallet address. */
  display_suffix: z.string().nullable(),
  status: PaymentMethodStatusSchema,
  is_guest: z.boolean(),
  country: z.string().nullable(),
  details: PaymentMethodDetailsSchema,
  /** Left out when nothing was recorded. */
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

const createBase = {
  /** Sent in the body, not the query. Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  /** Customer that owns the method. A method with a customer is saved for later use. */
  customer_id: IdSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
};

export const CreateWalletPaymentMethodParamsSchema = z.strictObject({
  ...createBase,
  kind: z.literal(PaymentMethodKind.WALLET),
  brand: WalletBrandSchema,
  /** The customer's account at the wallet, in the brand's own form. Stored masked only. */
  handle: z.string().max(254).optional(),
  /** Cash App's name for its handle. Stored masked only. */
  cashtag: z.string().max(21).optional(),
});
export type CreateWalletPaymentMethodParams = z.input<typeof CreateWalletPaymentMethodParamsSchema>;

export const CreateCryptoPaymentMethodParamsSchema = z.strictObject({
  ...createBase,
  kind: z.literal(PaymentMethodKind.CRYPTO),
  /** For example `usdc`. */
  asset: z.string().min(1).max(32),
  /** For example `solana`. */
  network: z.string().min(1).max(32),
  /** Address the customer pays from, when known. */
  payer_address: z.string().max(128).optional(),
  /** Where an overpayment return or a refund goes. */
  refund_address: z.string().max(128).optional(),
});
export type CreateCryptoPaymentMethodParams = z.input<typeof CreateCryptoPaymentMethodParamsSchema>;

/** Wallet or crypto method. Card methods are saved by confirming a payment with `save: true`. */
export const CreatePaymentMethodParamsSchema = z.discriminatedUnion("kind", [
  CreateWalletPaymentMethodParamsSchema,
  CreateCryptoPaymentMethodParamsSchema,
]);
export type CreatePaymentMethodParams = z.input<typeof CreatePaymentMethodParamsSchema>;

/** Only an active, non-guest method can be attached, and only to a non-guest customer of the same account. */
export const AttachPaymentMethodParamsSchema = z.strictObject({
  customer_id: IdSchema,
});
export type AttachPaymentMethodParams = z.input<typeof AttachPaymentMethodParamsSchema>;
