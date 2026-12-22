/**
 * Verbatim copies of the backend request and response schemas the SDK talks to
 * (hsrcpay monorepo, packages/core/payments/src/**\/infrastructure/in/http). Every request the SDK
 * emits is parsed against these, and every sample response is parsed against the DTO schemas, so a
 * contract drift on either side fails the suite. Update this file together with the backend.
 * Routing policy, transactions, routing plans and available methods are in backend-schemas.payments.ts.
 */
import z from "zod";

export const BACKEND_ENUMS = {
  /** The 2026-12-19 contract accepts every currency of the shared `Currency` enum. */
  currency: ["USD", "TRY", "EUR", "GBP", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "CAD", "MXN", "BRL", "RUB"],
  paymentStatus: [
    "CREATED",
    "REQUIRES_PAYMENT_METHOD",
    "REQUIRES_ACTION",
    "PROCESSING",
    "REQUIRES_REVIEW",
    "SUCCEEDED",
    "AUTHORIZED",
    "CANCELED",
    "REFUNDED",
    "EXPIRED",
  ],
  chargeStatus: [
    "CREATED",
    "REQUIRES_ACTION",
    "AUTHORIZED",
    "REQUIRES_CAPTURE",
    "PARTIALLY_CAPTURED",
    "CAPTURED",
    "CANCELED",
    "FAILED",
    "REFUNDED",
    "EXPIRED",
    "DECLINED",
    "PROCESSING",
    "UNDERPAID",
    "OVERPAID",
  ],
  refundReason: ["DEFAULT", "CUSTOMER_REQUEST", "RESTOCK", "FRAUD", "OTHER"],
  chargeAttemptReason: ["INITIAL", "ROUTING_NEXT_CANDIDATE", "THREE_DS_VERIFIED_NON_SECURE_FALLBACK", "CLIENT_RETRY"],
  /** payments/domain/enums.ts `RoutingPlanOrigin`. */
  routingOrigin: ["AUTOPILOT", "POLICY", "PINNED"],
  /** provider-specs `CUSTOMER_ACTIONS`. */
  customerAction: ["none", "three_ds", "redirect", "qr", "push_transfer"],
  /** provider-specs `METHOD_KINDS`. */
  methodKind: ["card", "wallet", "bank_debit", "bank_transfer", "crypto"],
  /** provider-specs `WALLET_BRANDS`. */
  walletBrand: ["cash_app_pay", "papara", "paypal"],
  capture: ["automatic", "manual"],
  cardAuthentication: ["required", "automatic", "off"],
  reuse: ["customer_initiated", "merchant_initiated"],
  channel: ["web", "mobile_app"],
} as const;

const currency = z.enum(BACKEND_ENUMS.currency);
const instant = z.string();
/** provider-specs `nonEmpty`. */
const nonEmpty = <T extends z.ZodType>(item: T) => z.tuple([item], item);

/* ---------- requests ---------- */

/** payments/domain/payment-preferences.ts */
export const PaymentPreferencesSchema = z.strictObject({
  methodKinds: nonEmpty(z.enum(BACKEND_ENUMS.methodKind)).optional(),
  capture: z.enum(BACKEND_ENUMS.capture).default("automatic"),
  card: z
    .strictObject({ authentication: z.enum(BACKEND_ENUMS.cardAuthentication).default("automatic") })
    .default({ authentication: "automatic" }),
  reuse: z.enum(BACKEND_ENUMS.reuse).optional(),
  channel: z.enum(BACKEND_ENUMS.channel).optional(),
  configIds: nonEmpty(z.string().min(1)).optional(),
});

export const PaymentPreferencesOverrideSchema = z.strictObject({
  methodKinds: nonEmpty(z.enum(BACKEND_ENUMS.methodKind)).optional(),
  capture: z.enum(BACKEND_ENUMS.capture).optional(),
  card: z.strictObject({ authentication: z.enum(BACKEND_ENUMS.cardAuthentication) }).optional(),
  reuse: z.enum(BACKEND_ENUMS.reuse).optional(),
  channel: z.enum(BACKEND_ENUMS.channel).optional(),
  configIds: nonEmpty(z.string().min(1)).optional(),
});

/** schemas/payment/payment-method.schema.ts */
const CardPanSchema = z
  .string()
  .refine((value) => /^[\d\s-]+$/.test(value) && /^\d{12,19}$/.test(value.replace(/[\s-]/g, "")), {
    message: "Card number must be 12 to 19 digits",
  });

export const CardSchema = z.object({
  name: z.string(),
  pan: CardPanSchema,
  month: z.string().regex(/^(0?[1-9]|1[0-2])$/, "Expiry month must be 1 to 12"),
  year: z.string().regex(/^(\d{2}|\d{4})$/, "Expiry year must be 2 or 4 digits"),
  cvv: z
    .string()
    .regex(/^(\d{3,4})?$/, "CVV must be 3 or 4 digits")
    .optional(),
});

export const WalletInputSchema = z.object({
  brand: z.enum(BACKEND_ENUMS.walletBrand),
  handle: z.string().max(254).optional(),
  cashtag: z.string().max(21).optional(),
});

export const CryptoInputSchema = z.object({
  asset: z.string().min(1).max(32),
  network: z.string().min(1).max(32),
  payer_address: z.string().max(128).optional(),
  refund_address: z.string().max(128).optional(),
});

export const PaymentMethodObjectSchema = z.object({
  type: z.enum(["card", "wallet", "crypto"]),
  data: z.xor([CardSchema, WalletInputSchema, CryptoInputSchema]),
  save: z.boolean().optional(),
});

export const HostedCardPaymentMethodSchema = z.strictObject({ type: z.literal("card"), hosted: z.literal(true) });

export const PaymentMethodSchema = z.xor([PaymentMethodObjectSchema, HostedCardPaymentMethodSchema, z.object({ id: z.string() })]);

export const PaymentCreateBodySchema = z
  .object({
    preferences: PaymentPreferencesSchema.optional(),
    amount: z.coerce.number().int().positive().nonnegative().min(10).optional(),
    installments: z.number().int().min(1).nonnegative().positive().max(64).optional(),
    currency: currency.optional(),
    customer_id: z.string().optional(),
    product_id: z.string().optional(),
    price_id: z.string().optional(),
    top_up_wallet_id: z.string().min(1).optional(),
    metadata: z
      .record(z.string(), z.any())
      .superRefine((val, ctx) => {
        if (val && Object.keys(val).length > 100) ctx.addIssue({ code: "custom", message: "Metadata must not exceed 100 key-value pairs" });
      })
      .optional(),
  })
  .superRefine((c, ctx) => {
    if (c.preferences?.capture === "manual" && (c?.installments || 0) > 0) {
      ctx.addIssue({ code: "custom", message: "Capture must be automatic for installment payments" });
    }
  });

export const PaymentCreateQuerySchema = z.object({ account_id: z.string().optional() });

/** schemas/payment/schemas.ts browserDriversField; the drivers come from @hsrcpay/provider-specs BROWSER_DRIVERS. */
const browserDriversField = z.array(z.enum(["stripe", "razorpay", "felix"])).max(8).optional();

export const PaymentConfirmBodySchema = z.object({
  payment_method: PaymentMethodSchema.optional(),
  preparation_id: z.string().min(1).optional(),
  installments: z.number().int().min(1).max(64).optional(),
  drivers: browserDriversField,
  preferences: PaymentPreferencesOverrideSchema.optional(),
  payer_identity: z
    .object({
      ip_address: z.string().nullable().default(null),
      user_agent: z.string().nullable().default(null),
      ip_address_details: z.record(z.string(), z.unknown()).nullable().default(null),
    })
    .default({ ip_address: null, ip_address_details: null, user_agent: null }),
});

export const ConfirmHeadersSchema = z.looseObject({ "idempotency-key": z.string().min(1).max(255).optional() });

/** PaymentPrepareSchema body: a card with its data only. */
export const PaymentPrepareBodySchema = z.object({
  payment_method: PaymentMethodSchema.and(z.object({ type: z.literal("card") })),
  drivers: browserDriversField,
});

/** PaymentContinueSchema body. */
export const PaymentContinueBodySchema = z.object({
  charge_id: z.string().min(1),
  provider_return: z.record(z.string().max(128), z.string().max(4096)).optional(),
  drivers: browserDriversField,
});

export const PaymentRefundBodySchema = z
  .object({
    reason: z.enum(BACKEND_ENUMS.refundReason).optional(),
    reason_other: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    destination: z
      .object({ address: z.string(), network: z.string(), asset: z.string().optional(), memo: z.string().optional() })
      .optional(),
    overpay_return: z.boolean().optional(),
    amount: z.number().int().positive().optional(),
    refund_to: z.enum(["original", "wallet"]).optional(),
    wallet_id: z.string().min(1).optional(),
  })
  .default({});

const includeFlag = z.coerce.boolean().optional();
const paymentIncludes = {
  include_charges: includeFlag,
  include_routing_plans: includeFlag,
  include_events: includeFlag,
  include_customer: includeFlag,
  include_payment_provider_details: includeFlag,
};

export const PaymentListQuerySchema = z.object({
  account_id: z.string().optional(),
  customer_id: z.string().optional(),
  product_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
  ...paymentIncludes,
});

export const PaymentGetQuerySchema = z.object({ account_id: z.string().optional(), ...paymentIncludes });

export const PaymentTimelineQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  starting_after: z.string().optional(),
});

export const ChargeListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

export const ChargeGetQuerySchema = z.object({ include_attempt_details: z.coerce.boolean().optional() });

export const RefundListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
  charge_id: z.string().optional(),
  payment_id: z.string().optional(),
});

/* ---------- responses ---------- */

export const ChargeAttemptDtoSchema = z.object({
  charge_id: z.string(),
  attempt_no: z.number().nullable(),
  attempt_reason: z.enum(BACKEND_ENUMS.chargeAttemptReason),
  customer_action: z.enum(BACKEND_ENUMS.customerAction),
  three_ds_status: z.string().nullable(),
  decline_class: z.string().nullable(),
  decline_code: z.string().nullable(),
  provider_decline_code: z.string().nullable(),
  retryable: z.boolean(),
});

export const ChargeCryptoQuoteDtoSchema = z.object({
  asset: z.string(),
  network: z.string(),
  asset_amount: z.string(),
  rate: z.string(),
  expires_at: instant,
  provider_quote_id: z.string().nullable(),
  received_amount: z.string().nullable(),
});

export const ChargeDtoSchema = z.looseObject({
  object: z.literal("charge"),
  id: z.string(),
  payment_id: z.string().nullable(),
  payment_method_id: z.string().nullable(),
  customer_id: z.string().nullable(),
  account_id: z.string().nullable(),
  product_id: z.string().nullable(),
  price_id: z.string().nullable(),
  status: z.enum(BACKEND_ENUMS.chargeStatus),
  amount: z.number(),
  authorized_amount: z.number(),
  captured_amount: z.number(),
  refunded_amount: z.number(),
  currency,
  installments: z.number(),
  security: z.record(z.string(), z.unknown()).nullable(),
  transaction: z.record(z.string(), z.unknown()).nullable(),
  exchanges: z.array(z.unknown()),
  details: z.record(z.string(), z.unknown()),
  performance: z.looseObject({ duration: z.number().nullable() }).nullable(),
  metadata: z.record(z.string(), z.unknown()),
  routing_plan_id: z.string().nullable(),
  routing_origin: z.enum(BACKEND_ENUMS.routingOrigin).nullable(),
  attempt_no: z.number().nullable(),
  previous_charge_id: z.string().nullable().optional(),
  attempt_reason: z.enum(BACKEND_ENUMS.chargeAttemptReason).optional(),
  decline_class: z.string().nullable().optional(),
  provider_identifier: z.string(),
  payment_provider_config_id: z.string(),
  method_key: z.string(),
  operation: z.enum(["sale", "authorize"]),
  capture_mode: z.enum(["native", "emulated", "none"]),
  customer_action: z.enum(BACKEND_ENUMS.customerAction),
  definition_hash: z.string(),
  execution: z.record(z.string(), z.unknown()),
  quote: ChargeCryptoQuoteDtoSchema.nullable(),
  created_at: instant,
  updated_at: instant,
  completed_at: instant.nullable().optional(),
  superseded_at: instant.nullable().optional(),
  attempt: ChargeAttemptDtoSchema.optional(),
  attempt_details: z
    .object({
      authorizations: z.array(z.record(z.string(), z.unknown())),
      captures: z.array(z.record(z.string(), z.unknown())),
      three_ds_challenges: z.array(z.record(z.string(), z.unknown())),
    })
    .optional(),
});

export const RoutingPlanCoreDtoSchema = z.looseObject({
  object: z.literal("routing_plan"),
  id: z.string(),
  account_id: z.string(),
  payment_id: z.string(),
  request_id: z.string().nullable(),
  trace_id: z.string().nullable(),
  current_index: z.number(),
  routing_origin: z.enum(BACKEND_ENUMS.routingOrigin),
  candidates: z.unknown(),
  metadata: z.unknown(),
  created_at: instant,
  updated_at: instant,
});

/** dtos/next-action.dto.ts */
export const PaymentNextActionDtoSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("three_ds_form"), url: z.string() }),
  z.object({ type: z.literal("redirect"), url: z.string() }),
  z.object({ type: z.literal("qr"), data: z.string(), expires_at: z.string().optional() }),
  z.object({
    type: z.literal("push_transfer"),
    address: z.string(),
    asset: z.string(),
    network: z.string(),
    amount: z.string(),
    expires_at: z.string(),
    memo: z.string().optional(),
  }),
  z.object({
    type: z.literal("client_confirm"),
    charge_id: z.string(),
    driver: z.enum(["stripe", "razorpay", "felix"]),
    public_key: z.string().nullable(),
    params: z.record(z.string(), z.string()),
  }),
]);

/** dtos/payment-preparation.dto.ts */
export const PaymentPreparationDtoSchema = z.object({
  object: z.literal("payment_preparation"),
  id: z.string(),
  payment_id: z.string(),
  status: z.enum(["open", "used", "expired"]),
  source: z.enum(["fields", "server"]),
  card: z.object({
    brand: z.string().nullable(),
    network: z.string().nullable(),
    funding: z.string().nullable(),
    origin: z.enum(["domestic", "international"]).nullable(),
    issuer: z.string().nullable(),
    issuer_country: z.string().nullable(),
    bin: z.string().nullable(),
    last4: z.string().nullable(),
    exp_month: z.number().nullable(),
    exp_year: z.number().nullable(),
  }),
  risk: z.object({
    card_country: z.string().nullable(),
    ip_country: z.string().nullable(),
    country_match: z.boolean().nullable(),
    entry: z.enum(["elements", "checkout", "dashboard", "merchant_form", "server", "mobile_app"]),
    entry_origin: z.string().nullable(),
  }),
  options: z.object({ installments: z.array(z.number().int()), three_ds_required: z.boolean() }),
  route_preview: z.object({ drivers: z.array(z.enum(["stripe", "razorpay", "felix"])), popup: z.boolean() }),
  amount: z.number(),
  currency: z.string(),
  expires_at: z.string(),
  used_at: z.string().nullable(),
  created_at: z.string(),
});

export const PaymentDtoSchema = z.looseObject({
  object: z.literal("payment"),
  id: z.string(),
  account_id: z.string().nullable(),
  customer_id: z.string().nullable(),
  product_id: z.string().nullable(),
  price_id: z.string().nullable(),
  amount: z.number(),
  currency,
  status: z.enum(BACKEND_ENUMS.paymentStatus),
  metadata: z.record(z.string(), z.unknown()).optional(),
  created_at: instant,
  updated_at: instant,
  checkout_session_id: z.string().nullable(),
  installments: z.number().nullable(),
  preferences: z.record(z.string(), z.unknown()),
  next_action: PaymentNextActionDtoSchema.nullable(),
  routing_origin: z.enum(BACKEND_ENUMS.routingOrigin).nullable().optional(),
  refunded_amount: z.number(),
  purpose: z.enum(["payment", "wallet_top_up"]),
  wallet_id: z.string().nullable(),
  wallet_amount: z.number(),
  charges: z.array(ChargeDtoSchema).optional(),
  latest_attempt: ChargeAttemptDtoSchema.nullable().optional(),
  customer: z.record(z.string(), z.unknown()).optional(),
  routing_plans: z.array(RoutingPlanCoreDtoSchema).optional(),
  events: z.array(z.record(z.string(), z.unknown())).optional(),
});

export const RefundDtoSchema = z.looseObject({
  object: z.literal("refund"),
  id: z.string(),
  charge_id: z.string().nullable(),
  payment_id: z.string().nullable(),
  target: z.enum(["original", "wallet"]),
  wallet_id: z.string().nullable(),
  status: z.string(),
  reason: z.string(),
  reason_other: z.string().nullable(),
  metadata: z.unknown(),
  amount: z.number(),
  currency,
  destination: z
    .object({ address: z.string(), network: z.string(), asset: z.string().optional(), memo: z.string().optional() })
    .nullable(),
  asset_amount: z.string().nullable(),
  rate: z.string().nullable(),
  provider_quote_id: z.string().nullable(),
  overpay_return: z.boolean(),
  created_at: instant,
  updated_at: instant,
});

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

export const ConfirmDataSchema = z.looseObject({
  payment: PaymentDtoSchema,
  confirmResult: z.looseObject({
    ok: z.boolean(),
    results: z.array(z.any()),
    latestResult: z.any().optional(),
    paymentNextAction: z.any().optional(),
    latest_attempt: ChargeAttemptDtoSchema.nullable().optional(),
  }),
});

export const timelineDataSchema = z.object({ entries: z.array(TimelineEntrySchema), has_more: z.boolean() });

export const dataEnvelope = <T extends z.ZodType>(data: T) =>
  z.looseObject({ message: z.literal("success"), success: z.literal(true), data });

export const pageEnvelope = <T extends z.ZodType>(item: T) =>
  z.looseObject({
    message: z.literal("success"),
    success: z.literal(true),
    data: z.array(item),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    pages: z.number().int().nonnegative(),
  });

/** v1 error envelope (API 2026-12-19): `{ success: false, message, error: { type, code, message, param, request_id } }`. */
export const errorEnvelopeSchema = z.looseObject({
  message: z.string(),
  success: z.literal(false),
  error: z.looseObject({
    type: z.enum(["invalid_request", "authentication", "permission", "not_found", "conflict", "rate_limit", "card_error", "provider_error", "api_error"]),
    code: z.string(),
    message: z.string(),
    param: z.string().nullable(),
    request_id: z.string().nullable(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
