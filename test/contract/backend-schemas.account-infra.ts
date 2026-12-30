/**
 * Backend request and response schemas of the account-infra group, copied from the hsrcpay monorepo. Keep in sync:
 * - payment providers and configs: packages/core/payments/src/payment-providers/infrastructure/adapters/in/http/
 *   {schemas,dtos} and domain/behaviour/fee-rule.behaviour.ts (the fee rule body the use case validates)
 * - config routing: packages/core/payments/src/routing-plans/infrastructure/in/http/{schemas,dtos}/routing-policy*
 * - search: packages/core/search/src/search/{infrastructure/in/http/schemas,application/search.deps.types.ts}
 * - webhooks: packages/core/webhook-delivery/src/{infrastructure/in/http/{schemas,dtos},domain/enums.ts}
 * - reports: packages/core/payments/src/reports/infrastructure/in/http/{schemas,dtos}
 * - account: packages/core/accounts/src/{accounts,settings}/infrastructure/in/http/schemas,
 *   packages/core/audit/src/audit-events/infrastructure/adapters/in/http/audit.schemas.ts
 */
import z from "zod";
import { BACKEND_ENUMS } from "./backend-schemas";

export const ACCOUNT_INFRA_ENUMS = {
  methodKind: ["card", "wallet", "bank_debit", "bank_transfer", "crypto"],
  providerEnvironment: ["production", "sandbox"],
  configStatus: ["active", "disabled"],
  cardOrigin: ["domestic", "international"],
  routingTargetKind: ["config", "split", "cheapest"],
  searchCategory: ["customer", "account", "account_membership", "api_key", "payment_provider", "routing_plan"],
  webhookDeliveryStatus: ["PENDING", "PROCESSING", "SUCCEEDED", "FAILED"],
  webhookDeliveryAttemptStatus: ["PENDING", "SUCCEEDED", "FAILED"],
  reportType: ["payments", "refunds", "disputes"],
  activityCategory: ["ACCESS", "CHANGE", "SECURITY", "BILLING", "SYSTEM", "ADMIN"],
  activityOutcome: ["SUCCESS", "FAILURE", "DENIED"],
  activitySeverity: ["INFO", "NOTICE", "WARNING", "CRITICAL"],
  activityActorType: ["USER", "API_KEY", "PUBLISHABLE_KEY", "PARTNER", "OPERATOR", "SYSTEM", "CUSTOMER", "PUBLIC", "CONNECTOR"],
} as const;

const currency = z.enum(BACKEND_ENUMS.currency);

/* ---------- payment providers ---------- */

const catalogModeQuery = {
  account_id: z.string().optional(),
  sandbox_mode: z.enum(["true", "false"]).optional(),
};

export const ProviderCatalogSearchQuerySchema = z.object({
  ...catalogModeQuery,
  query: z.string().optional(),
  method_kind: z.enum(ACCOUNT_INFRA_ENUMS.methodKind).optional(),
  method_key: z.string().optional(),
  country: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

export const ProviderCatalogGetQuerySchema = z.object(catalogModeQuery);

const CatalogFieldPublicDtoSchema = z.object({
  key: z.string(),
  label: z.string(),
  secret: z.boolean(),
  required: z.boolean(),
  help_text: z.string().nullable(),
  placeholder: z.string().nullable(),
  order: z.number().nullable(),
});

export const ProviderCatalogItemPublicDtoSchema = z.looseObject({
  object: z.literal("payment_provider"),
  identifier: z.string(),
  name: z.string(),
  family: z.string(),
  countries: z.union([z.literal("global"), z.array(z.string())]),
  environments: z.array(z.string()),
  definition_hash: z.string(),
  credentials_fields: z.array(CatalogFieldPublicDtoSchema),
  options_fields: z.array(CatalogFieldPublicDtoSchema),
  credentials_schema: z.record(z.string(), z.unknown()).nullable(),
  options_schema: z.record(z.string(), z.unknown()).nullable(),
  ingest: z.record(z.string(), z.unknown()),
  method_kinds: z.array(z.string()),
  method_keys: z.array(z.string()),
  capabilities: z.array(z.unknown()),
  suggested_allowed_capabilities: z.array(z.unknown()),
  browser: z
    .object({
      driver: z.string(),
      public_key_field: z.string().nullable(),
      window: z.enum(["inline", "popup"]),
    })
    .nullable(),
});

/* ---------- payment provider configs ---------- */

const allowedCapabilitiesField = z.array(z.record(z.string(), z.unknown()));

export const ConfigListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

export const ConfigCreateQuerySchema = z.object({ account_id: z.string() });

export const ConfigCreateBodySchema = z.object({
  name: z.string().optional().default("unnamed provider config"),
  provider_identifier: z.string(),
  status: z.enum(ACCOUNT_INFRA_ENUMS.configStatus).optional(),
  credentials: z.record(z.string(), z.unknown()),
  options: z.record(z.string(), z.unknown()).optional(),
  allowed_capabilities: allowedCapabilitiesField,
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const ConfigUpdateBodySchema = z.object({
  name: z.string().optional(),
  status: z.enum(ACCOUNT_INFRA_ENUMS.configStatus).optional(),
  credentials: z.record(z.string(), z.unknown()).optional(),
  options: z.record(z.string(), z.unknown()).optional(),
  allowed_capabilities: allowedCapabilitiesField.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

/** HTTP layer of the fee rule routes (loose); the use case then applies `FeeRuleCreateBodySchema` below. */
export const FeeRuleCreateHttpBodySchema = z.object({
  method_key: z.string().nullable().optional(),
  installments: z.number().nullable().optional(),
  card_origin: z.enum(ACCOUNT_INFRA_ENUMS.cardOrigin).nullable().optional(),
  currency: z.string().nullable().optional(),
  percent_bps: z.number(),
  fixed_minor: z.union([z.string(), z.number()]),
  fixed_currency: z.string(),
});

export const FeeRuleUpdateHttpBodySchema = FeeRuleCreateHttpBodySchema.partial();

const MinorSchema = z
  .union([z.string().regex(/^\d+$/, "must be a non-negative integer"), z.number().int().min(0).safe()])
  .transform((value) => BigInt(value));

const matchShape = {
  method_key: z.string().min(1).nullable(),
  installments: z.number().int().min(2).nullable(),
  card_origin: z.enum(ACCOUNT_INFRA_ENUMS.cardOrigin).nullable(),
  currency: currency.nullable(),
};

const priceShape = {
  percent_bps: z.number().int().min(0).max(10_000),
  fixed_minor: MinorSchema,
  fixed_currency: currency,
};

export const FeeRuleCreateBodySchema = z.strictObject({
  method_key: matchShape.method_key.optional(),
  installments: matchShape.installments.optional(),
  card_origin: matchShape.card_origin.optional(),
  currency: matchShape.currency.optional(),
  ...priceShape,
});

export const FeeRuleUpdateBodySchema = z.strictObject({
  method_key: matchShape.method_key.optional(),
  installments: matchShape.installments.optional(),
  card_origin: matchShape.card_origin.optional(),
  currency: matchShape.currency.optional(),
  percent_bps: priceShape.percent_bps.optional(),
  fixed_minor: priceShape.fixed_minor.optional(),
  fixed_currency: priceShape.fixed_currency.optional(),
});

export const FeeRulePublicDtoSchema = z.looseObject({
  object: z.literal("payment_provider_config_fee_rule"),
  id: z.string(),
  payment_provider_config_id: z.string(),
  method_key: z.string().nullable(),
  installments: z.number().nullable(),
  card_origin: z.enum(ACCOUNT_INFRA_ENUMS.cardOrigin).nullable(),
  currency: z.string().nullable(),
  percent_bps: z.number(),
  fixed_minor: z.string(),
  fixed_currency: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

const MethodKindDtoSchema = z.enum(ACCOUNT_INFRA_ENUMS.methodKind);

export const FeeRuleReadDtoSchema = FeeRulePublicDtoSchema.extend({
  method_label: z.string(),
  method_kind: MethodKindDtoSchema.nullable(),
  installments_label: z.string(),
  percent: z.string(),
});

export const FeeRuleOptionsDtoSchema = z.object({
  object: z.literal("payment_provider_config_fee_rule_options"),
  methods: z.array(
    z.object({
      method_key: z.string(),
      label: z.string(),
      kind: MethodKindDtoSchema,
      supports_installments: z.boolean(),
      installment_counts: z.array(z.number()),
      card_origin_applicable: z.boolean(),
    }),
  ),
  supports_installments: z.boolean(),
  card_origins: z.array(z.enum(ACCOUNT_INFRA_ENUMS.cardOrigin)),
  currencies: z.array(z.string()),
  percent_bps: z.object({ min: z.number(), max: z.number() }),
});

export const PaymentProviderConfigPublicDtoSchema = z.looseObject({
  object: z.literal("payment_provider_config"),
  id: z.string(),
  account_id: z.string(),
  name: z.string(),
  provider_identifier: z.string(),
  status: z.enum(ACCOUNT_INFRA_ENUMS.configStatus),
  webhook_url: z.string().nullable(),
  credentials: z.record(z.string(), z.unknown()),
  options: z.record(z.string(), z.unknown()),
  allowed_capabilities: z.array(z.unknown()),
  definition_hash_at_write: z.string(),
  definition_issues: z.array(z.object({ path: z.string(), code: z.string(), message: z.string() })),
  health: z.object({
    condition: z.enum(["working", "partly_working", "not_working", "not_verified", "off"]),
    restricted_operations: z.array(z.string()),
    findings: z.array(z.unknown()),
    webhook: z.object({ setup: z.string().nullable(), state: z.string(), last_notification_at: z.string().nullable() }),
    provider_account_id: z.string().nullable(),
    account_mode: z.enum(["live", "test"]).nullable(),
    last_checked_at: z.string().nullable(),
    last_passed_at: z.string().nullable(),
    locked_credential_fields: z.array(z.string()),
  }),
  metadata: z.record(z.string(), z.unknown()),
  deleted: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
  fee_rules: z.array(FeeRulePublicDtoSchema).optional(),
});

export const ConfigRoutingQuerySchema = z.object({ account_id: z.string().optional() });

export const RoutingPolicyConfigReferencesDtoSchema = z.object({
  config_id: z.string(),
  policy: z.object({ id: z.string(), version: z.number().int() }).nullable(),
  referenced: z.boolean(),
  references: z.array(
    z.object({
      rule_id: z.string().nullable(),
      rule_name: z.string().nullable(),
      step_id: z.string(),
      step_position: z.number().int().min(1),
      target_kind: z.enum(ACCOUNT_INFRA_ENUMS.routingTargetKind),
    }),
  ),
});

/* ---------- search ---------- */

export const SearchPathSchema = z.object({ query: z.string().min(3) });

/** The HTTP layer takes any string; the service answers 400 `Invalid category` outside `searchCategory`. */
export const SearchQuerySchema = z.object({
  account_id: z.string(),
  category: z.enum(ACCOUNT_INFRA_ENUMS.searchCategory).optional(),
});

/* ---------- webhooks ---------- */

export const WebhookAccountQuerySchema = z.object({ account_id: z.string().optional() });

export const WebhookCreateBodySchema = z.object({
  endpoint: z.string().url(),
  enabled_events: z.array(z.string()),
});

export const WebhookUpdateBodySchema = z.object({
  endpoint: z.string().url().optional(),
  enabled_events: z.array(z.string()).optional(),
  secret: z.string().optional(),
});

export const WebhookDeliveryListQuerySchema = z.object({
  account_id: z.string().optional(),
  webhook_id: z.string().optional(),
  page: z.coerce.number().positive().optional().default(1),
  limit: z.coerce.number().positive().optional().default(20),
});

export const WebhookPublicDtoSchema = z.looseObject({
  object: z.literal("webhook"),
  id: z.string(),
  account_id: z.string(),
  endpoint: z.string(),
  enabled_events: z.array(z.string()),
  secret: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const WebhookSecretDtoSchema = z.object({ webhook_id: z.string(), secret: z.string() });

export const WebhookDeliveryAttemptPublicDtoSchema = z.looseObject({
  object: z.literal("webhook_delivery_attempt"),
  id: z.string(),
  delivery_id: z.string(),
  status: z.string(),
  response_code: z.number().nullable(),
  response_body: z.unknown().nullable(),
  response_body_length: z.number().nullable(),
  fail_reason: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const WebhookDeliveryPublicDtoSchema = z.looseObject({
  object: z.literal("webhook_delivery"),
  id: z.string(),
  webhook_id: z.string(),
  event_id: z.string().nullable(),
  event_type: z.string(),
  status: z.string(),
  attempts: z.number(),
  next_retry_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  delivery_attempts: z.array(WebhookDeliveryAttemptPublicDtoSchema).optional(),
  webhook: WebhookPublicDtoSchema.optional(),
});

/* ---------- reports ---------- */

export const ReportPaymentsSummaryQuerySchema = z.object({
  account_id: z.string().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  currency: currency.optional(),
});

export const ReportExportQuerySchema = z.object({ account_id: z.string().optional() });

export const ReportExportBodySchema = z.object({
  type: z.enum(ACCOUNT_INFRA_ENUMS.reportType),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  currency: currency.optional(),
});

const minor = z.number().int();

const ReportDailyPointDtoSchema = z.strictObject({
  date: z.string(),
  gross_volume: minor,
  refunded_amount: minor,
  net_volume: minor,
  payment_count: z.number().int().min(0),
});

export const PaymentsSummaryDtoSchema = z.strictObject({
  start: z.string(),
  end: z.string(),
  currencies: z.array(
    z.strictObject({
      currency,
      gross_volume: minor,
      payment_count: z.number().int().min(0),
      refunded_amount: minor,
      refund_count: z.number().int().min(0),
      disputed_amount: minor,
      dispute_count: z.number().int().min(0),
      dispute_lost_amount: minor,
      net_volume: minor,
      series: z.array(ReportDailyPointDtoSchema),
    }),
  ),
});

export const ReportExportDtoSchema = z.strictObject({
  type: z.enum(ACCOUNT_INFRA_ENUMS.reportType),
  filename: z.string(),
  content_type: z.string(),
  content: z.string(),
  row_count: z.number().int().min(0),
});

/* ---------- account ---------- */

export const AccountUpdateBodySchema = z.object({
  name: z.string().optional(),
  country: z.enum(["US", "TR"]).optional(),
  timezone: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const AccountRequirementViewSchema = z.strictObject({
  object: z.literal("account_requirement"),
  id: z.string(),
  account_id: z.string(),
  kind: z.string(),
  kyc: z.boolean(),
  subject: z.strictObject({ type: z.string(), id: z.string() }),
  asks: z.array(z.string()),
  effects: z.array(
    z.strictObject({
      id: z.string(),
      stop: z.string(),
      when: z.record(z.string(), z.string()).nullable(),
      from: z.string(),
      in_force: z.boolean(),
    }),
  ),
  notice: z.boolean(),
  note: z.string().nullable(),
  status: z.string(),
  decision_note: z.string().nullable(),
  next_effect_at: z.string().nullable(),
  submitted_at: z.string().nullable(),
  decided_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

/** What `PUT /v1/accounts/:id` answers. */
export const AccountPublicDtoSchema = z.strictObject({
  id: z.string(),
  workspace_id: z.string().nullable(),
  name: z.string(),
  country: z.enum(["US", "TR"]),
  timezone: z.string(),
  prod_account_id: z.string().nullable(),
  deleted: z.boolean(),
  metadata: z.record(z.string(), z.unknown()),
  platform_billing_currency: currency,
  created_at: z.string(),
  updated_at: z.string(),
  object: z.literal("account"),
});

/** What `GET /v1/accounts/:id` answers. */
export const AccountDetailDtoSchema = AccountPublicDtoSchema.extend({
  requirements_status: z.enum(["clear", "attention_required", "restricted"]),
  requirements: z.array(AccountRequirementViewSchema),
  partner_suspension: z
    .strictObject({ partner_id: z.string(), level: z.enum(["workspace", "account"]), reason: z.string(), at: z.string() })
    .nullable(),
});

export const SettingsUpdateBodySchema = z.strictObject({
  changes: z.record(z.string(), z.unknown()),
  expected: z.record(z.string(), z.string().nullable()).optional(),
});

export const SettingsAuditQuerySchema = z.object({
  key: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  starting_after: z.string().optional(),
});

export const ActivityListQuerySchema = z.object({
  action: z.string().min(1).optional(),
  resource_type: z.string().min(1).optional(),
  resource_id: z.string().min(1).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  starting_after: z.string().regex(/^\d+$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  actor_type: z
    .preprocess(
      (value) => (typeof value === "string" ? value.split(",").map((part) => part.trim()).filter(Boolean) : value),
      z.array(z.enum(ACCOUNT_INFRA_ENUMS.activityActorType)).min(1).max(8),
    )
    .optional(),
  actor_id: z.string().min(1).max(200).optional(),
});

export const AuditEventDtoSchema = z.looseObject({
  id: z.string(),
  occurred_at: z.string(),
  action: z.string(),
  category: z.string(),
  outcome: z.string(),
  severity: z.string(),
  description: z.string(),
});
