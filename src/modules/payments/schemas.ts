import { z } from "zod";
import {
  CurrencySchema,
  IdSchema,
  InstantSchema,
  MetadataSchema,
  PageParamsSchema,
} from "../../core/schemas";
import { ChargeAttemptSchema, ChargeSchema, RoutingOriginSchema, RoutingPlanCoreSchema } from "../charges/schemas";
import { RefundReasonSchema } from "../refunds/schemas";

export const PaymentStatus = {
  CREATED: "CREATED",
  REQUIRES_PAYMENT_METHOD: "REQUIRES_PAYMENT_METHOD",
  REQUIRES_ACTION: "REQUIRES_ACTION",
  PROCESSING: "PROCESSING",
  /** Crypto funds arrived outside the quote tolerance: `payments.accept` or `payments.refund` them. */
  REQUIRES_REVIEW: "REQUIRES_REVIEW",
  SUCCEEDED: "SUCCEEDED",
  AUTHORIZED: "AUTHORIZED",
  CANCELED: "CANCELED",
  REFUNDED: "REFUNDED",
  EXPIRED: "EXPIRED",
} as const;
export const PaymentStatusSchema = z.enum(PaymentStatus);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

/* ---------- preferences ---------- */

/** Method kinds a payment may be paid with (`preferences.methodKinds`). */
export const PreferredMethodKind = {
  CARD: "card",
  WALLET: "wallet",
  BANK_DEBIT: "bank_debit",
  BANK_TRANSFER: "bank_transfer",
  CRYPTO: "crypto",
} as const;
export const PreferredMethodKindSchema = z.enum(PreferredMethodKind);
export type PreferredMethodKind = z.infer<typeof PreferredMethodKindSchema>;

/** `automatic` captures on success, `manual` only authorizes (capture later with `payments.capture`). */
export const PaymentCapture = { AUTOMATIC: "automatic", MANUAL: "manual" } as const;
export const PaymentCaptureSchema = z.enum(PaymentCapture);
export type PaymentCapture = z.infer<typeof PaymentCaptureSchema>;

/** Card 3D Secure: `required` only 3DS, `off` only non-3DS, `automatic` 3DS first, then non-3DS by the fallback rules. */
export const CardAuthentication = { REQUIRED: "required", AUTOMATIC: "automatic", OFF: "off" } as const;
export const CardAuthenticationSchema = z.enum(CardAuthentication);
export type CardAuthentication = z.infer<typeof CardAuthenticationSchema>;

export const PaymentReuse = { CUSTOMER_INITIATED: "customer_initiated", MERCHANT_INITIATED: "merchant_initiated" } as const;
export const PaymentReuseSchema = z.enum(PaymentReuse);
export type PaymentReuse = z.infer<typeof PaymentReuseSchema>;

/** Picks redirect or QR for wallets. */
export const PaymentChannel = { WEB: "web", MOBILE_APP: "mobile_app" } as const;
export const PaymentChannelSchema = z.enum(PaymentChannel);
export type PaymentChannel = z.infer<typeof PaymentChannelSchema>;

/** What a payment asks for, as the API returns it. `capture` and `card` are always filled in. Keys are camelCase. */
export const PaymentPreferencesSchema = z.looseObject({
  methodKinds: z.array(PreferredMethodKindSchema).optional(),
  capture: PaymentCaptureSchema,
  card: z.looseObject({ authentication: CardAuthenticationSchema }),
  reuse: PaymentReuseSchema.optional(),
  channel: PaymentChannelSchema.optional(),
  /** Pinned provider configs; the account routing policy is skipped. */
  configIds: z.array(z.string()).optional(),
});
export type PaymentPreferences = z.infer<typeof PaymentPreferencesSchema>;

const preferenceFields = {
  /** Allowed method kinds; omitted = every kind the account can use. */
  methodKinds: z.array(PreferredMethodKindSchema).min(1).optional(),
  capture: PaymentCaptureSchema.optional(),
  reuse: PaymentReuseSchema.optional(),
  channel: PaymentChannelSchema.optional(),
  /** Pins provider configs; the account routing policy is skipped. */
  configIds: z.array(IdSchema).min(1).optional(),
};

/** `preferences` of `payments.create`. Every field is optional; the API fills in `automatic` for capture and 3DS. */
export const PaymentPreferencesParamsSchema = z.strictObject({
  ...preferenceFields,
  card: z.strictObject({ authentication: CardAuthenticationSchema.optional() }).optional(),
});
export type PaymentPreferencesParams = z.input<typeof PaymentPreferencesParamsSchema>;

/** `preferences` of `payments.confirm`: overrides the payment's preferences for this confirm. Left-out fields keep their value. */
export const PaymentPreferencesOverrideSchema = z.strictObject({
  ...preferenceFields,
  card: z.strictObject({ authentication: CardAuthenticationSchema }).optional(),
});
export type PaymentPreferencesOverride = z.input<typeof PaymentPreferencesOverrideSchema>;

/* ---------- next action ---------- */

/**
 * What the customer does next while the payment is `REQUIRES_ACTION`: a 3D Secure form or a redirect (one-time
 * `url`), a QR code (`data`), or a crypto push transfer. `amount` of a push transfer is a decimal string.
 */
export const PaymentNextActionSchema = z.discriminatedUnion("type", [
  z.looseObject({ type: z.literal("three_ds_form"), url: z.string() }),
  z.looseObject({ type: z.literal("redirect"), url: z.string() }),
  z.looseObject({ type: z.literal("qr"), data: z.string(), expires_at: InstantSchema.optional() }),
  z.looseObject({
    type: z.literal("push_transfer"),
    address: z.string(),
    asset: z.string(),
    network: z.string(),
    amount: z.string(),
    expires_at: InstantSchema,
    memo: z.string().optional(),
  }),
]);
export type PaymentNextAction = z.infer<typeof PaymentNextActionSchema>;

/* ---------- responses ---------- */

/** Amounts are integers in minor units (cents). */
export const PaymentSchema = z.looseObject({
  object: z.literal("payment"),
  id: z.string(),
  account_id: z.string().nullable(),
  customer_id: z.string().nullable(),
  product_id: z.string().nullable(),
  price_id: z.string().nullable(),
  amount: z.number(),
  currency: CurrencySchema,
  status: PaymentStatusSchema,
  metadata: z.record(z.string(), z.unknown()).optional(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  checkout_session_id: z.string().nullable(),
  installments: z.number().nullable(),
  preferences: PaymentPreferencesSchema,
  /** Set while the payment is `REQUIRES_ACTION`; null otherwise. */
  next_action: PaymentNextActionSchema.nullable(),
  /** Origin of the last confirm's routing plan, when set. */
  routing_origin: RoutingOriginSchema.nullable().optional(),
  /** Present with `include_charges: true`. */
  charges: z.array(ChargeSchema).optional(),
  /** Outcome of the active charge; present when charges are expanded. */
  latest_attempt: ChargeAttemptSchema.nullable().optional(),
  /** Linked customer record; present with `include_customer: true`. */
  customer: z.record(z.string(), z.unknown()).optional(),
  /** Present with `include_routing_plans: true`. */
  routing_plans: z.array(RoutingPlanCoreSchema).optional(),
  /** Timeline events; present with `include_events: true`. */
  events: z.array(z.record(z.string(), z.unknown())).optional(),
});
export type Payment = z.infer<typeof PaymentSchema>;

export const ConfirmResultSchema = z.looseObject({
  ok: z.boolean(),
  results: z.array(z.unknown()),
  latestResult: z.unknown().optional(),
  /** What the customer does next (3D Secure, redirect, QR, push transfer); absent when nothing is needed. */
  paymentNextAction: PaymentNextActionSchema.optional(),
  latest_attempt: ChargeAttemptSchema.nullable().optional(),
});
export type ConfirmResult = z.infer<typeof ConfirmResultSchema>;

export const ConfirmedPaymentSchema = z.looseObject({ payment: PaymentSchema, confirmResult: ConfirmResultSchema });
export type ConfirmedPayment = z.infer<typeof ConfirmedPaymentSchema>;

/** One way to pay a payment, once per method key however many provider configs take it. */
export const AvailablePaymentMethodSchema = z.looseObject({
  /** For example `card:visa`, `wallet:cash_app_pay`. */
  method_key: z.string(),
  /** `card`, `wallet`, `bank_debit`, `bank_transfer` or `crypto`. */
  kind: z.string(),
  /** Display name, for example `Cash App Pay`. */
  label: z.string(),
  /** What the customer may have to do: `redirect`, `qr`, `three_ds`, ... */
  customer_actions: z.array(z.string()),
  /** Customer countries (ISO 3166-1 alpha-2) the method is limited to; null = any country. */
  customer_countries: z.array(z.string()).nullable(),
});
export type AvailablePaymentMethod = z.infer<typeof AvailablePaymentMethodSchema>;

export const AvailablePaymentMethodsSchema = z.looseObject({ methods: z.array(AvailablePaymentMethodSchema) });
export type AvailablePaymentMethods = z.infer<typeof AvailablePaymentMethodsSchema>;

export const TimelineEntrySchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  reason_code: z.string().nullable(),
  severity: z.enum(["neutral", "info", "success", "warning", "danger"]),
  actor: z.enum(["system", "provider", "merchant", "customer"]),
  params: z.record(z.string(), z.unknown()),
  occurred_at: z.string(),
  refs: z.looseObject({
    charge_id: z.string().nullable(),
    attempt_no: z.number().nullable(),
    routing_plan_id: z.string().nullable(),
    ingest_event_id: z.string().nullable(),
    provider_identifier: z.string().nullable(),
  }),
  default_text: z.looseObject({ title: z.string(), description: z.string() }),
});
export type TimelineEntry = z.infer<typeof TimelineEntrySchema>;

export const PaymentTimelineSchema = z.looseObject({ entries: z.array(TimelineEntrySchema), has_more: z.boolean() });
export type PaymentTimeline = z.infer<typeof PaymentTimelineSchema>;

/* ---------- request parameters ---------- */

const includeFlags = {
  include_charges: z.boolean().optional(),
  include_routing_plans: z.boolean().optional(),
  include_events: z.boolean().optional(),
  include_customer: z.boolean().optional(),
  /** Reserved by the API and has no effect; provider snapshots are on the charges with `include_charges: true`. */
  include_payment_provider_details: z.boolean().optional(),
};

export const CreatePaymentParamsSchema = z
  .strictObject({
    /** Minor units, integer, at least 10. Omit when `price_id` sets the amount; with neither, the API charges 100. */
    amount: z.number().int().min(10, "must be at least 10 (minor units, 10 = 0.10)").optional(),
    currency: CurrencySchema.optional(),
    customer_id: IdSchema.optional(),
    product_id: IdSchema.optional(),
    price_id: IdSchema.optional(),
    /** Capture, card authentication, method kinds, reuse, channel and pinned configs. Keys are camelCase. */
    preferences: PaymentPreferencesParamsSchema.optional(),
    /** 1 to 64; needs `preferences.capture` automatic or unset. */
    installments: z.number().int().min(1).max(64).optional(),
    metadata: MetadataSchema.optional(),
    /** Owning account; defaults to the account of the API key. */
    account_id: IdSchema.optional(),
  })
  .refine((p) => !(p.preferences?.capture === "manual" && (p.installments ?? 0) > 0), {
    path: ["preferences", "capture"],
    message: "capture must be automatic for installment payments",
  });
export type CreatePaymentParams = z.input<typeof CreatePaymentParamsSchema>;

export const RetrievePaymentParamsSchema = z.strictObject({ account_id: IdSchema.optional(), ...includeFlags });
export type RetrievePaymentParams = z.input<typeof RetrievePaymentParamsSchema>;

export const ListPaymentsParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
  customer_id: IdSchema.optional(),
  product_id: IdSchema.optional(),
  ...includeFlags,
});
export type ListPaymentsParams = z.input<typeof ListPaymentsParamsSchema>;

/** Card number: 12 to 19 digits; spaces and dashes between them are allowed (the API removes them). */
const CardPanSchema = z
  .string()
  .refine((value) => /^[\d\s-]+$/.test(value) && /^\d{12,19}$/.test(value.replace(/[\s-]/g, "")), {
    message: "Card number must be 12 to 19 digits",
  });

/** Raw card data, checked with the API's own format rules. */
export const CardSchema = z.strictObject({
  name: z.string(),
  pan: CardPanSchema,
  month: z.string().regex(/^(0?[1-9]|1[0-2])$/, "Expiry month must be 1 to 12"),
  year: z.string().regex(/^(\d{2}|\d{4})$/, "Expiry year must be 2 or 4 digits"),
  /** Optional: some flows send no CVV. When given it must be 3 or 4 digits; an empty string counts as absent. */
  cvv: z
    .string()
    .regex(/^(\d{3,4})?$/, "CVV must be 3 or 4 digits")
    .optional(),
});
export type Card = z.infer<typeof CardSchema>;

export const WalletInputBrand = { CASH_APP_PAY: "cash_app_pay", PAPARA: "papara", PAYPAL: "paypal" } as const;
export const WalletInputBrandSchema = z.enum(WalletInputBrand);
export type WalletInputBrand = z.infer<typeof WalletInputBrandSchema>;

/** A wallet the customer pays with. `handle` names the customer's account in the brand's own form; stored masked. */
export const WalletInputSchema = z.strictObject({
  brand: WalletInputBrandSchema,
  handle: z.string().max(254).optional(),
  /** Cash App's name for the handle. */
  cashtag: z.string().max(21).optional(),
});
export type WalletInput = z.input<typeof WalletInputSchema>;

/** A crypto (asset, network) pair the customer pays with, for example `{ asset: "usdc", network: "solana" }`. */
export const CryptoInputSchema = z.strictObject({
  asset: z.string().min(1).max(32),
  network: z.string().min(1).max(32),
  /** Address the customer pays from, when known. */
  payer_address: z.string().max(128).optional(),
  /** Where an overpay return or a refund goes. */
  refund_address: z.string().max(128).optional(),
});
export type CryptoInput = z.input<typeof CryptoInputSchema>;

/**
 * The method to confirm with: inline card, wallet or crypto data (`save: true` keeps it for later), a card that the
 * provider's own page collects (`{ type: "card", hosted: true }`, never saved), or a saved method `{ id }`.
 */
export const PaymentMethodInputSchema = z.union([
  z.strictObject({ type: z.literal("card"), data: CardSchema, save: z.boolean().optional() }),
  z.strictObject({ type: z.literal("wallet"), data: WalletInputSchema, save: z.boolean().optional() }),
  z.strictObject({ type: z.literal("crypto"), data: CryptoInputSchema, save: z.boolean().optional() }),
  z.strictObject({ type: z.literal("card"), hosted: z.literal(true) }),
  z.strictObject({ id: IdSchema }),
]);
export type PaymentMethodInput = z.input<typeof PaymentMethodInputSchema>;

export const PayerIdentitySchema = z.strictObject({
  ip_address: z.string().nullable().optional(),
  user_agent: z.string().nullable().optional(),
  ip_address_details: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type PayerIdentity = z.input<typeof PayerIdentitySchema>;

export const ConfirmPaymentParamsSchema = z.strictObject({
  payment_method: PaymentMethodInputSchema,
  /** Overrides the payment's preferences for this confirm; `configIds` pins provider configs. */
  preferences: PaymentPreferencesOverrideSchema.optional(),
  payer_identity: PayerIdentitySchema.optional(),
});
export type ConfirmPaymentParams = z.input<typeof ConfirmPaymentParamsSchema>;

export const RefundPaymentParamsSchema = z.strictObject({
  reason: RefundReasonSchema.optional(),
  reason_other: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  /** Crypto payments: where the refund goes; required when the provider refunds to an address. */
  destination: z
    .strictObject({
      address: z.string(),
      /** Must match the payment's network. */
      network: z.string(),
      asset: z.string().optional(),
      /** Memo or destination tag. */
      memo: z.string().optional(),
    })
    .optional(),
  /** Crypto payments: refund only the overpaid difference. Needs a `destination`. */
  overpay_return: z.boolean().optional(),
});
export type RefundPaymentParams = z.input<typeof RefundPaymentParamsSchema>;

export const PaymentTimelineParamsSchema = z.strictObject({
  limit: z.number().int().min(1).max(100).optional(),
  starting_after: IdSchema.optional(),
});
export type PaymentTimelineParams = z.input<typeof PaymentTimelineParamsSchema>;
