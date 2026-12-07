import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";
import {
  ChargeCaptureModeSchema,
  ChargeCustomerActionSchema,
  ChargeOperationSchema,
  ChargeSchema,
  RoutingOriginSchema,
  RoutingPlanCoreSchema,
} from "../charges/schemas";

/* ---------- execution steps ---------- */

/** When a later step may run: it runs when ANY of its preconditions holds for the previous attempt. */
export const RoutingStepPrecondition = {
  /** The 3D Secure step could not authenticate at all; no issuer authorization happened. */
  AFTER_THREE_DS_UNAVAILABLE: "after_three_ds_unavailable",
  /** 3D Secure was verified, then the issuer soft declined (account setting gated). */
  AFTER_VERIFIED_THREE_DS_SOFT_DECLINE: "after_verified_three_ds_soft_decline",
} as const;
export const RoutingStepPreconditionSchema = z.enum(RoutingStepPrecondition);
export type RoutingStepPrecondition = z.infer<typeof RoutingStepPreconditionSchema>;

/**
 * One execution step of a routing plan or a routing simulation: a provider config and how it runs. Keys are
 * camelCase. Read the steps of a plan with `z.array(RoutingExecutionStepSchema).parse(plan.candidates)`.
 */
export const RoutingExecutionStepSchema = z.looseObject({
  configId: z.string(),
  providerIdentifier: z.string(),
  family: z.string(),
  /** Method key with the processing network, for example `card:visa`. */
  methodKey: z.string(),
  operation: ChargeOperationSchema,
  captureMode: ChargeCaptureModeSchema,
  customerAction: ChargeCustomerActionSchema,
  /** Cards: `non_secure`, `three_ds`, `three_ds_pay`, `hosted_three_ds` or `hosted_non_secure`. */
  cardFlow: z.string().nullable().optional(),
  installments: z.number().nullable(),
  /** Estimated cost in minor units, as a decimal string. */
  estimatedCostMinor: z.string().nullable(),
  /** Hash of the provider definition the step was planned with. */
  definitionHash: z.string(),
  preconditions: z.array(RoutingStepPreconditionSchema).optional(),
  /** Crypto steps: finality and tolerances the charge is judged by. */
  crypto: z.record(z.string(), z.unknown()).optional(),
  /** Provider call budget in milliseconds. */
  timeout: z.number().optional(),
});
export type RoutingExecutionStep = z.infer<typeof RoutingExecutionStepSchema>;

/** A provider config left out of a plan, with the reason (for example `currency_unsupported`). */
export const RoutingRejectedConfigSchema = z.looseObject({ configId: z.string(), reason: z.string() });
export type RoutingRejectedConfig = z.infer<typeof RoutingRejectedConfigSchema>;

/** `metadata` of a routing plan. */
export const RoutingPlanMetadataSchema = z.looseObject({ rejected: z.array(RoutingRejectedConfigSchema) });
export type RoutingPlanMetadata = z.infer<typeof RoutingPlanMetadataSchema>;

/* ---------- responses ---------- */

/** Payment as embedded in a routing plan (core fields only). */
export const RoutingPlanPaymentSchema = z.looseObject({
  object: z.literal("payment"),
  id: z.string(),
  account_id: z.string().nullable(),
  customer_id: z.string().nullable(),
  amount: z.number(),
  currency: z.string(),
  status: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  checkout_session_id: z.string().nullable(),
  installments: z.number().nullable(),
  routing_origin: RoutingOriginSchema.nullable().optional(),
});
export type RoutingPlanPayment = z.infer<typeof RoutingPlanPaymentSchema>;

/** Provider routing decision of one payment, with its charges and payment when requested. */
export const RoutingPlanSchema = RoutingPlanCoreSchema.extend({
  /** Present with `include_charges`. */
  charges: z.array(ChargeSchema).optional(),
  /** Present with `include_payment`. */
  payment: RoutingPlanPaymentSchema.optional(),
});
export type RoutingPlan = z.infer<typeof RoutingPlanSchema>;

/* ---------- request parameters ---------- */

const expansionFlags = {
  /** Accepted by the API, but the plan does not show attempts today; use `include_charges`. */
  include_attempts: z.boolean().optional(),
  include_charges: z.boolean().optional(),
  include_payment: z.boolean().optional(),
};

export const ListRoutingPlansParamsSchema = PageParamsSchema.extend({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  ...expansionFlags,
});
export type ListRoutingPlansParams = z.input<typeof ListRoutingPlansParamsSchema>;

export const RetrieveRoutingPlanParamsSchema = z.strictObject(expansionFlags);
export type RetrieveRoutingPlanParams = z.input<typeof RetrieveRoutingPlanParamsSchema>;
