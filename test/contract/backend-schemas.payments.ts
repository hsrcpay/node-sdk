/**
 * Verbatim copies of more backend schemas of the payments group (hsrcpay monorepo, packages/core/payments/src):
 * routing plans, transactions and available payment methods, plus the routing policy HTTP schemas of the
 * 2026-12-19 contract (document model: draft, versions, test cases). Update together with the backend.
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

/* ---------- routing policy (document model, API 2026-12-19) ---------- */

export const RoutingPolicyAccountQuerySchema = z.object({ account_id: z.string().optional() });

export const RoutingPolicyListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

const layout = z.record(z.string(), z.object({ x: z.number(), y: z.number() }));
const finding = z.object({ path: z.string(), code: z.string(), message: z.string() });
const findings = z.object({ errors: z.array(finding), warnings: z.array(finding) });

/** routing-policy HTTP schemas: `PUT /v1/routing-policy/draft`. */
export const RoutingPolicyDraftSaveBodySchema = z.strictObject({
  document: z.record(z.string(), z.unknown()),
  layout: layout.nullable().optional(),
});

/** `POST /v1/routing-policy/validate`. */
export const RoutingPolicyValidateBodySchema = z.strictObject({ document: z.unknown() });

/** `POST /v1/routing-policy/draft/publish`. */
export const RoutingPolicyPublishBodySchema = z.strictObject({
  document_hash: z.string().min(1),
  acknowledge_failing_tests: z.boolean().optional(),
});

/** `POST /v1/routing-policy/simulate`. */
export const RoutingPolicySimulateBodySchema = z.strictObject({
  sample: z.record(z.string(), z.unknown()),
  source: z.enum(["draft", "active", "document"]),
  document: z.unknown().optional(),
  outcomes: z.array(z.enum(["success", "soft_decline", "provider_error", "hard_decline"])).max(20).optional(),
});

/** `POST /v1/routing-policy/replay`. */
export const RoutingPolicyReplayBodySchema = z.strictObject({ days: z.number().int().min(1).max(90).optional() });

const testExpect = z.strictObject({ matched_rule_id: z.string().optional(), first_config_id: z.string().optional(), blocked: z.boolean().optional() });

/** `POST /v1/routing-policy/test-cases` and `PUT /v1/routing-policy/test-cases/{id}`. */
export const RoutingTestCaseBodySchema = z.strictObject({
  name: z.string().min(1).max(80),
  sample: z.record(z.string(), z.unknown()),
  expect: testExpect,
});

/** `POST /v1/routing-policy/test-cases/run`. */
export const RoutingTestRunBodySchema = z.strictObject({ source: z.enum(["draft", "active"]) });

export const RoutingPolicyDtoSchema = z.object({
  object: z.literal("routing_policy"),
  id: z.string(),
  account_id: z.string(),
  version: z.number().int().nullable(),
  status: z.enum(["draft", "active", "archived"]),
  document: z.unknown(),
  document_hash: z.string(),
  layout: layout.nullable(),
  created_by: z.string().nullable(),
  published_by: z.string().nullable(),
  published_at: instant.nullable(),
  created_at: instant,
  updated_at: instant,
});

export const RoutingPolicyStateDtoSchema = z.object({
  active: RoutingPolicyDtoSchema.nullable(),
  draft: RoutingPolicyDtoSchema.nullable(),
  draft_validation: findings.nullable(),
});

export const RoutingPolicyDraftDtoSchema = z.object({ draft: RoutingPolicyDtoSchema, validation: findings });

export const RoutingPolicyDiffDtoSchema = z.object({
  base_version: z.number().int().nullable(),
  added: z.array(z.object({ id: z.string(), name: z.string() })),
  removed: z.array(z.object({ id: z.string(), name: z.string() })),
  changed: z.array(z.object({ id: z.string(), name: z.string(), fields: z.array(z.enum(["name", "enabled", "when", "route", "position"])) })),
  default_route_changed: z.boolean(),
  unchanged: z.boolean(),
});

export const RoutingPolicyPublishDtoSchema = z.object({ policy: RoutingPolicyDtoSchema, diff: RoutingPolicyDiffDtoSchema, warnings: z.array(finding) });

export const RoutingPolicySummaryDtoSchema = z.object({
  object: z.literal("routing_policy_version"),
  id: z.string(),
  version: z.number().int(),
  status: z.enum(["active", "archived"]),
  published_by: z.string().nullable(),
  published_at: instant,
  rule_count: z.number().int(),
});

export const RoutingPolicyDisableDtoSchema = z.object({
  disabled: z.boolean(),
  policy_id: z.string().nullable(),
  version: z.number().int().nullable(),
});

export const RoutingPolicySimulationDtoSchema = z.object({
  policy_source: z.enum(["draft", "active", "document", "none"]),
  routing_origin: z.enum(["autopilot", "policy", "pinned"]),
  matched_rule_id: z.string().nullable(),
  route_kind: z.enum(["steps", "autopilot", "block"]).nullable(),
  blocked: z.object({ reason: z.string() }).nullable(),
  steps: z.array(
    z.object({
      config_id: z.string(),
      provider_identifier: z.string(),
      method_key: z.string(),
      policy_step_id: z.string().nullable(),
      continue_on: z.array(z.enum(["soft_decline", "provider_error"])),
      estimated_cost_minor: z.string().nullable(),
      customer_action: z.string(),
      card_flow: z.string().nullable(),
      preconditions: z.array(z.string()),
    }),
  ),
  rejected: z.array(z.object({ config_id: z.string(), reason: z.string() })),
  cascade: z.array(
    z.object({
      step_index: z.number().int(),
      config_id: z.string(),
      outcome: z.enum(["success", "soft_decline", "provider_error", "hard_decline"]),
      decision: z.enum(["stop", "next"]),
      reason: z.string(),
    }),
  ),
  warnings: z.array(finding),
});

export const RoutingPolicyReplayDtoSchema = z.object({
  days: z.number().int(),
  payments_considered: z.number().int(),
  changed: z.number().int(),
  active_rule_hits: z.record(z.string(), z.number().int()),
  draft_rule_hits: z.record(z.string(), z.number().int()),
});

export const RoutingTestCaseDtoSchema = z.object({
  object: z.literal("routing_policy_test_case"),
  id: z.string(),
  name: z.string(),
  sample: z.record(z.string(), z.unknown()),
  expect: testExpect,
  created_at: instant,
  updated_at: instant,
});

export const RoutingTestRunDtoSchema = z.object({
  source: z.enum(["draft", "active"]),
  passed: z.number().int(),
  failed: z.number().int(),
  results: z.array(
    z.object({
      test_case_id: z.string(),
      name: z.string(),
      passed: z.boolean(),
      actual: z.object({ matched_rule_id: z.string(), first_config_id: z.string().nullable(), blocked: z.boolean() }),
      mismatches: z.array(z.enum(["matched_rule_id", "first_config_id", "blocked"])),
    }),
  ),
});
