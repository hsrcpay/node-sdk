import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

export const ChargeStatus = {
  CREATED: "CREATED",
  REQUIRES_ACTION: "REQUIRES_ACTION",
  AUTHORIZED: "AUTHORIZED",
  REQUIRES_CAPTURE: "REQUIRES_CAPTURE",
  PARTIALLY_CAPTURED: "PARTIALLY_CAPTURED",
  CAPTURED: "CAPTURED",
  CANCELED: "CANCELED",
  FAILED: "FAILED",
  REFUNDED: "REFUNDED",
  EXPIRED: "EXPIRED",
  DECLINED: "DECLINED",
  /** Async methods: the provider saw the payment and it is not final yet (crypto confirming, wallet pending). */
  PROCESSING: "PROCESSING",
  /** Crypto: received less than the quote, outside the tolerance. */
  UNDERPAID: "UNDERPAID",
  /** Crypto: received more than the quote, outside the tolerance. */
  OVERPAID: "OVERPAID",
} as const;
export const ChargeStatusSchema = z.enum(ChargeStatus);
export type ChargeStatus = z.infer<typeof ChargeStatusSchema>;

/** Why a charge attempt was made. */
export const ChargeAttemptReason = {
  INITIAL: "INITIAL",
  ROUTING_NEXT_CANDIDATE: "ROUTING_NEXT_CANDIDATE",
  THREE_DS_VERIFIED_NON_SECURE_FALLBACK: "THREE_DS_VERIFIED_NON_SECURE_FALLBACK",
  CLIENT_RETRY: "CLIENT_RETRY",
} as const;
export const ChargeAttemptReasonSchema = z.enum(ChargeAttemptReason);
export type ChargeAttemptReason = z.infer<typeof ChargeAttemptReasonSchema>;

/**
 * What decided the provider order of a routing plan: `PINNED` (`preferences.configIds`), `POLICY` (a rule of the
 * account routing policy) or `AUTOPILOT` (no policy or no matching rule: cost order).
 */
export const RoutingOrigin = {
  AUTOPILOT: "AUTOPILOT",
  POLICY: "POLICY",
  PINNED: "PINNED",
} as const;
export const RoutingOriginSchema = z.enum(RoutingOrigin);
export type RoutingOrigin = z.infer<typeof RoutingOriginSchema>;

/** What the customer did on an attempt. `three_ds` is 3D Secure, `none` a server-to-server charge. */
export const ChargeCustomerAction = {
  NONE: "none",
  THREE_DS: "three_ds",
  REDIRECT: "redirect",
  QR: "qr",
  PUSH_TRANSFER: "push_transfer",
} as const;
export const ChargeCustomerActionSchema = z.enum(ChargeCustomerAction);
export type ChargeCustomerAction = z.infer<typeof ChargeCustomerActionSchema>;

/** Provider operation of a charge: `sale` captures at once, `authorize` only reserves the funds. */
export const ChargeOperation = { SALE: "sale", AUTHORIZE: "authorize" } as const;
export const ChargeOperationSchema = z.enum(ChargeOperation);
export type ChargeOperation = z.infer<typeof ChargeOperationSchema>;

/** How a charge is captured: by the provider (`native`), by the platform (`emulated`), or not at all (`none`). */
export const ChargeCaptureMode = { NATIVE: "native", EMULATED: "emulated", NONE: "none" } as const;
export const ChargeCaptureModeSchema = z.enum(ChargeCaptureMode);
export type ChargeCaptureMode = z.infer<typeof ChargeCaptureModeSchema>;

/**
 * Known decline classes. The API sends `decline_class` as a plain string, so the schemas keep it a string; compare
 * against these values.
 */
export const DeclineClass = {
  HARD: "hard",
  SOFT: "soft",
  PROVIDER_ERROR: "provider_error",
  INDETERMINATE: "indeterminate",
  AUTHENTICATION_REQUIRED: "authentication_required",
} as const;
export type DeclineClass = (typeof DeclineClass)[keyof typeof DeclineClass];

/**
 * Provider routing decision of one confirm; embedded on payments and extended by `routingPlans`.
 * `candidates` holds the execution steps in run order (see `RoutingExecutionStepSchema` in `routing-plans`); a step
 * with `preconditions` is a 3D Secure fallback of the same plan. `metadata.rejected` lists the configs left out.
 * Both stay untyped here because plans stored before the current step shape still exist.
 */
export const RoutingPlanCoreSchema = z.looseObject({
  object: z.literal("routing_plan"),
  id: z.string(),
  account_id: z.string(),
  payment_id: z.string(),
  request_id: z.string().nullable(),
  trace_id: z.string().nullable(),
  current_index: z.number(),
  routing_origin: RoutingOriginSchema,
  candidates: z.unknown(),
  metadata: z.unknown(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type RoutingPlanCore = z.infer<typeof RoutingPlanCoreSchema>;

/** Outcome summary of one provider attempt. */
export const ChargeAttemptSchema = z.looseObject({
  charge_id: z.string(),
  attempt_no: z.number().nullable(),
  attempt_reason: ChargeAttemptReasonSchema,
  /** What the customer did on this attempt; `three_ds` means it ran with 3D Secure. */
  customer_action: ChargeCustomerActionSchema,
  three_ds_status: z.string().nullable(),
  /** One of `DeclineClass`; null when the attempt did not fail. */
  decline_class: z.string().nullable(),
  decline_code: z.string().nullable(),
  provider_decline_code: z.string().nullable(),
  /** True when another confirm can make sense (soft declines, provider errors, authentication required). */
  retryable: z.boolean(),
});
export type ChargeAttempt = z.infer<typeof ChargeAttemptSchema>;

/** 3D Secure fields shared by authorizations, captures and challenges. */
const threeDsFields = {
  provider_reference: z.string().nullable(),
  eci: z.string().nullable(),
  cavv: z.string().nullable(),
  xid: z.string().nullable(),
  md_status: z.string().nullable(),
  transaction_id: z.string().nullable(),
  ds_trans_id: z.string().nullable(),
  acs_trans_id: z.string().nullable(),
  three_ds_version: z.string().nullable(),
  trans_status: z.string().nullable(),
  authentication_value: z.string().nullable(),
  liability_shift: z.boolean().nullable(),
  enrolled: z.string().nullable(),
};

/** Network response fields of authorizations and captures. */
const networkFields = {
  auth_code: z.string().nullable(),
  rrn: z.string().nullable(),
  stan: z.string().nullable(),
  host_response_code: z.string().nullable(),
  response_code: z.string().nullable(),
  response_message: z.string().nullable(),
};

export const ChargeAuthorizationSchema = z.looseObject({
  object: z.literal("charge_authorization"),
  id: z.string(),
  payment_id: z.string(),
  charge_id: z.string(),
  status: z.enum(["AUTHORIZED", "DECLINED"]),
  amount: z.number().nullable(),
  currency: CurrencySchema.nullable(),
  error: z.string().nullable(),
  ...networkFields,
  ...threeDsFields,
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type ChargeAuthorization = z.infer<typeof ChargeAuthorizationSchema>;

export const ChargeCaptureSchema = z.looseObject({
  object: z.literal("charge_capture"),
  id: z.string(),
  payment_id: z.string(),
  charge_id: z.string(),
  amount: z.number(),
  currency: CurrencySchema,
  status: z.enum(["COMPLETED", "FAILED"]),
  authorization_id: z.string().nullable(),
  ...networkFields,
  ...threeDsFields,
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type ChargeCapture = z.infer<typeof ChargeCaptureSchema>;

export const ChargeThreeDsChallengeSchema = z.looseObject({
  object: z.literal("charge_three_ds_challenge"),
  id: z.string(),
  payment_id: z.string(),
  charge_id: z.string(),
  status: z.enum(["INITIATED", "AUTHENTICATED", "FAILED"]),
  error_code: z.string().nullable(),
  error_message: z.string().nullable(),
  hsrcpay_comment: z.string().nullable(),
  ...threeDsFields,
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type ChargeThreeDsChallenge = z.infer<typeof ChargeThreeDsChallengeSchema>;

/** Provider-level records of one attempt: authorizations, captures and 3D Secure challenges. */
export const ChargeAttemptDetailsSchema = z.looseObject({
  authorizations: z.array(ChargeAuthorizationSchema),
  captures: z.array(ChargeCaptureSchema),
  three_ds_challenges: z.array(ChargeThreeDsChallengeSchema),
});
export type ChargeAttemptDetails = z.infer<typeof ChargeAttemptDetailsSchema>;

/** Crypto charges: the provider quote and what arrived on chain. Amounts and rates are decimal strings. */
export const ChargeCryptoQuoteSchema = z.looseObject({
  asset: z.string(),
  network: z.string(),
  asset_amount: z.string(),
  /** Presentment currency units per asset unit. */
  rate: z.string(),
  expires_at: InstantSchema,
  provider_quote_id: z.string().nullable(),
  /** Null until the provider sees funds. */
  received_amount: z.string().nullable(),
});
export type ChargeCryptoQuote = z.infer<typeof ChargeCryptoQuoteSchema>;

export const ChargeSchema = z.looseObject({
  object: z.literal("charge"),
  id: z.string(),
  payment_id: z.string().nullable(),
  payment_method_id: z.string().nullable(),
  customer_id: z.string().nullable(),
  account_id: z.string().nullable(),
  product_id: z.string().nullable(),
  price_id: z.string().nullable(),
  status: ChargeStatusSchema,
  amount: z.number(),
  authorized_amount: z.number(),
  captured_amount: z.number(),
  refunded_amount: z.number(),
  currency: CurrencySchema,
  installments: z.number(),
  security: z.record(z.string(), z.unknown()).nullable(),
  transaction: z.record(z.string(), z.unknown()).nullable(),
  exchanges: z.array(z.unknown()),
  details: z.record(z.string(), z.unknown()),
  performance: z.looseObject({ duration: z.number().nullable() }).nullable(),
  metadata: z.record(z.string(), z.unknown()),
  routing_plan_id: z.string().nullable(),
  routing_origin: RoutingOriginSchema.nullable(),
  /** Monotonic attempt number within the payment. */
  attempt_no: z.number().nullable(),
  previous_charge_id: z.string().nullable().optional(),
  attempt_reason: ChargeAttemptReasonSchema.optional(),
  /** One of `DeclineClass`; null when the attempt did not fail. */
  decline_class: z.string().nullable().optional(),
  /** Provider the attempt ran on, for example `stripe`. */
  provider_identifier: z.string(),
  payment_provider_config_id: z.string(),
  /** Method key with the processing network, for example `card:visa`. */
  method_key: z.string(),
  operation: ChargeOperationSchema,
  capture_mode: ChargeCaptureModeSchema,
  customer_action: ChargeCustomerActionSchema,
  /** Hash of the provider definition the attempt was planned with. */
  definition_hash: z.string(),
  /** Snapshot of the routing step the attempt ran (never credentials). */
  execution: z.record(z.string(), z.unknown()),
  /** Crypto charges only; null for other methods. */
  quote: ChargeCryptoQuoteSchema.nullable(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  /** When the attempt reached an outcome (authorized, captured, declined, failed, canceled). */
  completed_at: InstantSchema.nullable().optional(),
  /** Set when a newer attempt replaced this one. */
  superseded_at: InstantSchema.nullable().optional(),
  attempt: ChargeAttemptSchema.optional(),
  /** Present with `include_attempt_details: true`. */
  attempt_details: ChargeAttemptDetailsSchema.optional(),
});
export type Charge = z.infer<typeof ChargeSchema>;

export const ListChargesParamsSchema = PageParamsSchema.extend({ account_id: IdSchema.optional() });
export type ListChargesParams = z.input<typeof ListChargesParamsSchema>;

export const RetrieveChargeParamsSchema = z.strictObject({ include_attempt_details: z.boolean().optional() });
export type RetrieveChargeParams = z.input<typeof RetrieveChargeParamsSchema>;
