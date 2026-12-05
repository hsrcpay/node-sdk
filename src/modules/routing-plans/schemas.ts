import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";
import { ChargeSchema, RoutingOriginSchema, RoutingPlanCoreSchema } from "../charges/schemas";

/* ---------- responses ---------- */

/** Payment as embedded in a routing plan. */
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

export const ListRoutingPlansParamsSchema = PageParamsSchema.extend({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  include_attempts: z.boolean().optional(),
  include_charges: z.boolean().optional(),
  include_payment: z.boolean().optional(),
});
export type ListRoutingPlansParams = z.input<typeof ListRoutingPlansParamsSchema>;

export const RetrieveRoutingPlanParamsSchema = z.strictObject({
  include_attempts: z.boolean().optional(),
  include_charges: z.boolean().optional(),
  include_payment: z.boolean().optional(),
});
export type RetrieveRoutingPlanParams = z.input<typeof RetrieveRoutingPlanParamsSchema>;
