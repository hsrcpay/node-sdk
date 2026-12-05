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

/** Who picked the provider: the merchant directly, autopilot, or routing copilot. */
export const RoutingOrigin = {
  MERCHANT_DIRECT: "MERCHANT_DIRECT",
  AUTOPILOT: "AUTOPILOT",
  ROUTING_COPILOT: "ROUTING_COPILOT",
} as const;
export const RoutingOriginSchema = z.enum(RoutingOrigin);
export type RoutingOrigin = z.infer<typeof RoutingOriginSchema>;

/** Provider routing decision of one confirm; embedded on payments and extended by `routingPlans`. */
export const RoutingPlanCoreSchema = z.looseObject({
  object: z.literal("routing_plan"),
  id: z.string(),
  account_id: z.string(),
  payment_id: z.string(),
  request_id: z.string().nullable(),
  trace_id: z.string().nullable(),
  current_index: z.number(),
  routing_origin: RoutingOriginSchema,
  /** `confirm`, or `three_ds_verified_non_secure_fallback` for the automatic retry after a verified 3DS. */
  kind: z.string().optional(),
  /** The plan a fallback plan replaces. */
  parent_routing_plan_id: z.string().nullable().optional(),
  candidates: z.unknown(),
  metadata: z.unknown(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type RoutingPlanCore = z.infer<typeof RoutingPlanCoreSchema>;

/** Outcome summary of one provider attempt. */
export const ChargeAttemptSchema = z.object({
  charge_id: z.string(),
  attempt_no: z.number().nullable(),
  attempt_reason: ChargeAttemptReasonSchema,
  secure_mode: z.boolean(),
  three_ds_status: z.string().nullable(),
  /** hard | soft | provider_error | indeterminate; null when the attempt did not fail. */
  decline_class: z.string().nullable(),
  decline_code: z.string().nullable(),
  provider_decline_code: z.string().nullable(),
  /** True when another confirm can make sense (soft declines and provider errors). */
  retryable: z.boolean(),
});
export type ChargeAttempt = z.infer<typeof ChargeAttemptSchema>;

/** Provider-level records of one attempt: authorizations, captures and 3D Secure challenges. */
export const ChargeAttemptDetailsSchema = z.object({
  authorizations: z.array(z.record(z.string(), z.unknown())),
  captures: z.array(z.record(z.string(), z.unknown())),
  three_ds_challenges: z.array(z.record(z.string(), z.unknown())),
});
export type ChargeAttemptDetails = z.infer<typeof ChargeAttemptDetailsSchema>;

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
  /** Whether this attempt ran with 3D Secure. */
  secure_mode: z.boolean().optional(),
  /** hard | soft | provider_error | indeterminate; null when the attempt did not fail. */
  decline_class: z.string().nullable().optional(),
  payment_provider_id: z.string().nullable(),
  payment_provider_method_id: z.string().nullable(),
  /** Provider config as it was when the charge ran. */
  payment_provider_config_snapshot: z.record(z.string(), z.unknown()).nullable(),
  payment_provider_config_id: z.string().nullable().optional(),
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
