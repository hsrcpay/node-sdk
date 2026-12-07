/**
 * Verbatim copies of more backend schemas of the payments group (hsrcpay monorepo, packages/core/payments/src):
 * routing policy (HTTP schemas, the rule validation of the save use case and the simulate command), routing plans,
 * transactions and available payment methods. Update together with the backend.
 */
import z from "zod";
import { BACKEND_ENUMS, ChargeDtoSchema, PaymentDtoSchema } from "./backend-schemas";

const instant = z.string();
const nonEmpty = <T extends z.ZodType>(item: T) => z.tuple([item], item);
/** provider-specs model/method.ts */
const CountrySchema = z.enum(["US", "TR"]);
const CardNetworkSchema = z.enum(["visa", "mastercard", "troy", "amex", "discover", "maestro", "unionpay", "diners", "jcb"]);
const CardFundingSchema = z.enum(["credit", "debit", "prepaid"]);
const CardTokenSourceSchema = z.enum(["none", "apple_pay", "google_pay"]);
const MethodKindSchema = z.enum(BACKEND_ENUMS.methodKind);
const currency = z.enum(BACKEND_ENUMS.currency);

/* ---------- payments: available methods ---------- */

/** payments/infrastructure/in/http/dtos/available-method.dto.ts */
export const AvailablePaymentMethodDtoSchema = z.object({
  method_key: z.string(),
  kind: z.string(),
  label: z.string(),
  customer_actions: z.array(z.string()),
  customer_countries: z.array(z.string()).nullable(),
});

export const AvailableMethodsDataSchema = z.object({ methods: z.array(AvailablePaymentMethodDtoSchema) });

/* ---------- routing plans ---------- */

/** routing-plans/domain/types/routing-build.types.ts `StoredExecutionStepSchema` */
export const StoredExecutionStepSchema = z.object({
  configId: z.string(),
  providerIdentifier: z.string(),
  family: z.string(),
  methodKey: z.string(),
  operation: z.enum(["sale", "authorize"]),
  captureMode: z.enum(["native", "emulated", "none"]),
  customerAction: z.enum(BACKEND_ENUMS.customerAction),
  cardFlow: z.enum(["non_secure", "three_ds", "three_ds_pay", "hosted_three_ds", "hosted_non_secure"]).nullable().default(null),
  installments: z.number().int().nullable(),
  estimatedCostMinor: z.string().regex(/^-?\d+$/).nullable(),
  definitionHash: z.string(),
  preconditions: z.array(z.enum(["after_three_ds_unavailable", "after_verified_three_ds_soft_decline"])).optional(),
  crypto: z.record(z.string(), z.unknown()).optional(),
  timeout: z.number().int().positive().default(30_000),
});

export const RoutingPlanListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
  include_attempts: z.coerce.boolean().optional(),
  include_charges: z.coerce.boolean().optional(),
  include_payment: z.coerce.boolean().optional(),
});

export const RoutingPlanGetQuerySchema = z.object({
  include_attempts: z.coerce.boolean().optional(),
  include_charges: z.coerce.boolean().optional(),
  include_payment: z.coerce.boolean().optional(),
});

/** routing-plans/infrastructure/in/http/dtos/routing-plan.dto.ts */
export const PaymentPublicCoreDtoSchema = z.looseObject({
  object: z.literal("payment"),
  id: z.string(),
  account_id: z.string().nullable(),
  customer_id: z.string().nullable(),
  amount: z.number(),
  currency: z.string(),
  status: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  created_at: instant,
  updated_at: instant,
  checkout_session_id: z.string().nullable(),
  installments: z.number().nullable(),
  routing_origin: z.enum(BACKEND_ENUMS.routingOrigin).nullable().optional(),
});

export const RoutingPlanDtoSchema = z.looseObject({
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
  charges: z.array(ChargeDtoSchema).optional(),
  payment: PaymentPublicCoreDtoSchema.optional(),
});

/* ---------- transactions ---------- */

/**
 * transactions/infrastructure/in/http/dtos/*.ts. The declared transaction payment schema is a subset; the mapper
 * sends the full payment DTO (`mapPaymentToPublicDto`), so the copy here uses `PaymentDtoSchema`.
 */
export const TransactionPaymentMethodDtoSchema = z.looseObject({
  object: z.literal("payment_method"),
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string().nullable(),
  kind: MethodKindSchema,
  method_key: z.string(),
  display_brand: z.string().nullable(),
  display_suffix: z.string().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  is_guest: z.boolean(),
  country: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  save_preference: z.record(z.string(), z.unknown()).optional(),
  fingerprint: z.string().nullable().optional(),
  second_fingerprint: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()),
  deleted: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const TransactionDtoSchema = z.object({
  payment: PaymentDtoSchema,
  payment_methods: z.array(TransactionPaymentMethodDtoSchema),
  payment_provider_configs: z.array(
    z.looseObject({
      object: z.literal("payment_provider_config"),
      id: z.string(),
      account_id: z.string(),
      name: z.string(),
      provider_identifier: z.string(),
      status: z.string(),
      deleted: z.boolean(),
      created_at: z.string(),
      updated_at: z.string(),
    }),
  ),
  payment_providers: z.array(
    z.looseObject({ object: z.literal("payment_provider"), identifier: z.string(), name: z.string() }),
  ),
});

/* ---------- routing policy ---------- */

export const RoutingPolicyAccountQuerySchema = z.object({ account_id: z.string().optional() });

export const RoutingPolicyListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

/** routing-plans/domain/behaviour/routing-policy-codec.behaviour.ts */
const minorAmount = z.union([z.string().regex(/^\d+$/), z.number().int().nonnegative()]).transform((value) => BigInt(value));

export const RoutingPolicyWhenSchema = z.strictObject({
  methodKinds: nonEmpty(MethodKindSchema).optional(),
  methodKeys: nonEmpty(z.string()).optional(),
  currencies: nonEmpty(currency).optional(),
  amountMinor: z.strictObject({ min: minorAmount.optional(), max: minorAmount.optional() }).optional(),
  cardNetworks: nonEmpty(z.string()).optional(),
  cardCountries: nonEmpty(CountrySchema).optional(),
  issuers: nonEmpty(z.string()).optional(),
  binRanges: nonEmpty(z.strictObject({ from: z.string(), to: z.string() })).optional(),
  installments: z.strictObject({ min: z.number().int().optional(), max: z.number().int().optional() }).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

export const RoutingPolicyThenSchema = z.strictObject({
  configIds: nonEmpty(z.string()),
  strategy: z.enum(["ordered", "cheapest", "weighted"]),
  weights: z.record(z.string(), z.number().nonnegative()).optional(),
});

/** routing-policy-validation.behaviour.ts `RuleDraftSchema`: what the save use case parses each rule with. */
export const RuleDraftSchema = z.strictObject({ when: RoutingPolicyWhenSchema.default({}), then: RoutingPolicyThenSchema });

/** HTTP body of `PUT /v1/routing-policy`, plus the save use case's parse of the rules. */
export const RoutingPolicySaveBodySchema = z.object({
  rules: z.array(RuleDraftSchema),
  layout: z.unknown().optional(),
});

/** routing-policy.simulate.useCase.ts `SimulateRoutingPolicyCommandContract` (sample and rules). */
const CardSampleSchema = z.strictObject({
  kind: z.literal("card"),
  brand: CardNetworkSchema,
  acceptance_networks: z.array(CardNetworkSchema).optional(),
  funding: CardFundingSchema.default("credit"),
  country: CountrySchema.nullable().default(null),
  issuer: z.string().nullable().default(null),
  bin: z.string().regex(/^\d{1,19}$/).nullable().default(null),
  three_ds: z.enum(["enrolled", "not_enrolled", "unknown"]).default("unknown"),
  issuer_requires_three_ds: z.boolean().nullable().default(null),
  token_source: CardTokenSourceSchema.default("none"),
  platform_holds_card_data: z.boolean().default(false),
});

const SampleMethodSchema = z.discriminatedUnion("kind", [
  CardSampleSchema,
  z.strictObject({ kind: z.literal("crypto"), asset: z.string().regex(/^[a-z0-9_]+$/), network: z.string().regex(/^[a-z0-9_]+$/) }),
  z.strictObject({ kind: z.enum(["wallet", "bank_debit", "bank_transfer"]), method_key: z.string() }),
]);

export const RoutingPolicySimulateBodySchema = z.object({
  sample: z.strictObject({
    amount_minor: minorAmount,
    currency,
    method: SampleMethodSchema,
    customer_country: CountrySchema.nullable().default(null),
    installments: z.number().int().min(1).optional(),
    preferences: z
      .strictObject({
        method_kinds: z.array(MethodKindSchema).min(1).optional(),
        capture: z.enum(["automatic", "manual"]).default("automatic"),
        card_authentication: z.enum(["required", "automatic", "off"]).default("automatic"),
        reuse: z.enum(["customer_initiated", "merchant_initiated"]).optional(),
        channel: z.enum(["web", "mobile_app"]).optional(),
        config_ids: z.array(z.string()).min(1).optional(),
      })
      .default({ capture: "automatic", card_authentication: "automatic" }),
    metadata: z.record(z.string(), z.string()).default({}),
    seed: z.number().int().min(0).max(0xffffffff).default(0),
  }),
  rules: z.array(RuleDraftSchema).optional(),
});

/** routing-plans/infrastructure/in/http/dtos/routing-policy.dto.ts */
const IssueSchema = z.object({ path: z.string(), code: z.string(), message: z.string() });

export const RoutingPolicyRuleDtoSchema = z.object({
  object: z.literal("routing_policy_rule"),
  id: z.string(),
  priority: z.number().int(),
  when: z.record(z.string(), z.unknown()),
  then: z.record(z.string(), z.unknown()),
});

export const RoutingPolicyDtoSchema = z.object({
  object: z.literal("routing_policy"),
  id: z.string(),
  account_id: z.string(),
  version: z.number().int(),
  status: z.enum(["active", "archived"]),
  layout: z.unknown().nullable(),
  created_by: z.string().nullable(),
  created_at: instant,
  rules: z.array(RoutingPolicyRuleDtoSchema),
});

export const RoutingPolicySummaryDtoSchema = z.object({
  object: z.literal("routing_policy_version"),
  id: z.string(),
  version: z.number().int(),
  status: z.enum(["active", "archived"]),
  created_by: z.string().nullable(),
  created_at: instant,
  rule_count: z.number().int(),
});

export const RoutingPolicySaveDtoSchema = z.object({ policy: RoutingPolicyDtoSchema, warnings: z.array(IssueSchema) });

export const RoutingPolicyDisableDtoSchema = z.object({
  disabled: z.boolean(),
  policy_id: z.string().nullable(),
  version: z.number().int().nullable(),
});

export const RoutingPolicySimulationDtoSchema = z.object({
  policy_source: z.enum(["candidate", "active", "none"]),
  routing_origin: z.enum(["autopilot", "policy", "pinned"]),
  steps: z.array(z.record(z.string(), z.unknown())),
  rejected: z.array(z.object({ configId: z.string(), reason: z.string() })),
  warnings: z.array(IssueSchema),
});
