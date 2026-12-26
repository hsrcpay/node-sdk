/**
 * Backend schemas for the catalog-checkout group (products, prices, features, product features, checkout sessions,
 * payment links), copied from the hsrcpay monorepo. Paths are relative to `packages/core`. Keep in sync with the
 * backend. Only what `backend-schemas.more.ts` does not already cover.
 */
import { z } from "zod";

export const CC_ENUMS = {
  currency: ["USD", "TRY", "EUR", "GBP"],
  /** billing/src/billing-common/domain/enums.ts */
  customFieldType: ["TEXT", "NUMBER", "DROPDOWN", "CHECKBOX"],
  billingPeriodInterval: ["DAY", "WEEK", "MONTH", "YEAR"],
  billingPriceType: ["recurring", "one_time"],
  billingUsageType: ["licensed", "metered"],
  amountMode: ["FIXED", "CUSTOMER_INPUT", "LINE_ITEMS"],
  collectAddress: ["NONE", "BILLING", "BOTH"],
  afterCompletion: ["HOSTED_PAGE", "MESSAGE", "REDIRECT"],
  lineItemSource: ["CUSTOM", "PRODUCT_PRICE"],
  /** billing/src/checkout-sessions/domain/enums.ts */
  checkoutStatus: ["PENDING", "PROCESSING", "COMPLETED", "EXPIRED", "CANCELLED", "FAILED"],
  /** payments/src/payments/domain/enums.ts */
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
  /** billing/src/payment-links/domain/enums.ts */
  paymentLinkStatus: ["ACTIVE", "INACTIVE", "ARCHIVED", "EXPIRED"],
  /** billing/src/features/domain/enums.ts */
  featureType: ["boolean", "config", "capacity", "metered", "rate", "credit"],
  featureStatus: ["active", "archived"],
  featureConfigKind: ["string", "number", "boolean", "string_list"],
  featureAggregation: ["any", "priority", "union", "max", "min", "sum"],
} as const;

const currency = z.enum(CC_ENUMS.currency);

/* ---------- payments DTOs used by the hosted checkout read ---------- */

/** payments/src/payments/infrastructure/in/http/dtos/available-method.dto.ts */
export const AvailablePaymentMethodDtoSchema = z.object({
  method_key: z.string(),
  kind: z.string(),
  label: z.string(),
  customer_actions: z.array(z.string()),
  customer_countries: z.array(z.string()).nullable(),
});

/** payments/src/payments/infrastructure/in/http/dtos/next-action.dto.ts */
export const PaymentNextActionPublicDtoSchema = z.discriminatedUnion("type", [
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
]);

/* ---------- checkout sessions ---------- */

/** billing/src/checkout-sessions/domain/checkout-catalog.types.ts */
export const CheckoutLineItemCatalogSchema = z.object({
  product: z
    .object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      images: z.array(z.string()),
      marketing_features: z.array(z.string()),
      unit_label: z.string().nullable(),
      url: z.string().nullable(),
    })
    .nullable(),
  price: z
    .object({
      id: z.string(),
      type: z.enum(CC_ENUMS.billingPriceType),
      interval: z.enum(CC_ENUMS.billingPeriodInterval).nullable(),
      interval_count: z.number().int(),
      usage_type: z.enum(CC_ENUMS.billingUsageType),
      trial_period_days: z.number().int().nullable(),
    })
    .nullable(),
});

/** billing/src/billing-common/domain/custom-field.schema.ts */
export const BillingCustomFieldSnapshotListSchema = z.array(
  z.object({
    key: z.string().min(1),
    label: z.string().min(1),
    type: z.enum(CC_ENUMS.customFieldType),
    required: z.boolean(),
    placeholder: z.string().nullable().optional(),
    display_order: z.number().optional(),
  }),
);
export const BillingCustomFieldValuesSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));

/** billing/src/checkout-sessions/infrastructure/in/http/dtos/checkout-session.dto.ts */
export const CheckoutSessionLineItemDtoSchema = z.looseObject({
  object: z.literal("checkout_session_line_item"),
  id: z.string(),
  checkout_session_id: z.string(),
  source_type: z.enum(CC_ENUMS.lineItemSource),
  product_id: z.string().nullable().optional(),
  price_id: z.string().nullable().optional(),
  name: z.string(),
  description: z.string().nullable().optional(),
  unit_amount: z.number(),
  currency,
  quantity: z.number(),
  subtotal: z.number(),
  display_order: z.number().optional(),
  created_at: z.string(),
  catalog: CheckoutLineItemCatalogSchema.nullable().optional(),
});

export const CheckoutSessionPaymentDtoSchema = z.object({
  id: z.string(),
  status: z.enum(CC_ENUMS.paymentStatus),
  next_action: PaymentNextActionPublicDtoSchema.nullable(),
  wallet_id: z.string().nullable(),
  wallet_amount: z.number(),
});

export const CheckoutSessionFullDtoSchema = z.looseObject({
  object: z.literal("checkout_session"),
  id: z.string(),
  account_id: z.string(),
  payment_link_id: z.string().nullable().optional(),
  business_logo_url: z.string().nullable().optional(),
  business_name: z.string().nullable().optional(),
  status: z.enum(CC_ENUMS.checkoutStatus),
  currency,
  token: z.string(),
  amount_mode: z.enum(CC_ENUMS.amountMode),
  fixed_amount: z.number().nullable().optional(),
  customer_input_min: z.number().nullable().optional(),
  customer_input_max: z.number().nullable().optional(),
  customer_input_preset: z.number().nullable().optional(),
  customer_entered_amount: z.number().nullable().optional(),
  final_amount: z.number().nullable().optional(),
  collect_address: z.enum(CC_ENUMS.collectAddress),
  collect_name: z.boolean(),
  collect_phone: z.boolean(),
  after_completion_type: z.enum(CC_ENUMS.afterCompletion),
  after_completion_url: z.string().nullable().optional(),
  after_completion_message: z.string().nullable().optional(),
  custom_fields_schema: BillingCustomFieldSnapshotListSchema.nullable().optional(),
  custom_fields_values: BillingCustomFieldValuesSchema.nullable().optional(),
  payer_name: z.string().nullable().optional(),
  payer_email: z.string().nullable().optional(),
  payer_phone: z.string().nullable().optional(),
  payer_ip_address: z.string().nullable().optional(),
  payer_user_agent: z.string().nullable().optional(),
  payer_locale: z.string().nullable().optional(),
  billing_address: z.record(z.string(), z.unknown()).nullable().optional(),
  shipping_address: z.record(z.string(), z.unknown()).nullable().optional(),
  customer_id: z.string().nullable().optional(),
  payment_id: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
  cancelled_at: z.string().nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
  metadata: z.record(z.string(), z.unknown()),
  wallet_ids: z.array(z.string()),
  top_up_wallet_id: z.string().nullable(),
  wallets: z
    .array(z.object({ id: z.string(), name: z.string().nullable(), currency, available: z.number() }))
    .optional(),
  line_items: z.array(CheckoutSessionLineItemDtoSchema).optional(),
  sandbox_mode: z.boolean().optional(),
  payment_method_types: z.array(z.string()).optional(),
  payment_methods: z.array(AvailablePaymentMethodDtoSchema).optional(),
  payment: CheckoutSessionPaymentDtoSchema.nullable().optional(),
});

/**
 * billing/src/checkout-sessions/application/usecases/checkout-session/checkout-session.create.useCase.ts
 * (`CreateCheckoutSessionCommandContract`, the HTTP-visible part): the use case adds `.int()` to the HTTP `amount`.
 */
export const CheckoutCreateCommandAmountSchema = z.number().int().optional();

/**
 * billing/src/billing-common/domain/rules/amount-mode.rules.ts (`BillingCustomerInputRules.isAmountWithinRange`):
 * the customer-entered amount must be greater than 0, then within the session bounds.
 */
export const CheckoutCustomerAmountRule = z.bigint().refine((amount) => amount > 0n);

/* ---------- products (catalog/src/products/domain/rules/product-validation.rules.ts) ---------- */

function isSafeUrl(value: string, allowHttp: boolean): boolean {
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    return url.protocol === "https:" || (allowHttp && url.protocol === "http:");
  } catch {
    return false;
  }
}

export const ProductImagesInputSchema = z
  .array(
    z
      .string()
      .trim()
      .max(2048)
      .refine((value) => isSafeUrl(value, false)),
  )
  .max(8)
  .refine((images) => new Set(images).size === images.length);

export const ProductStatementDescriptorInputSchema = z
  .string()
  .trim()
  .min(5)
  .max(22)
  .refine((value) => /[A-Za-z]/.test(value))
  .refine((value) => !/[<>\\'"*]/.test(value))
  .refine((value) => /^[\x20-\x7E]+$/.test(value))
  .nullable();

export const ProductUnitLabelInputSchema = z.string().trim().max(12).nullable();

/* ---------- features (billing/src/features) ---------- */

/** domain/entitlement-value.schema.ts */
const DecimalAmountSchema = z.string().regex(/^\d+(\.\d{1,9})?$/);
const LimitSchema = z.union([z.number().int().nonnegative(), z.literal("unlimited")]);

export const EntitlementValueSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("boolean") }).strict(),
  z.object({ type: z.literal("config"), value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]) }).strict(),
  z.object({ type: z.literal("capacity"), limit: LimitSchema, per_unit: z.boolean().optional() }).strict(),
  z
    .object({
      type: z.literal("metered"),
      limit: z.union([z.literal("unlimited"), DecimalAmountSchema]),
      period: z.enum(["day", "week", "month"]),
      on_exceed: z.enum(["block", "bill", "notify"]),
      overage_price_id: z.string().min(1).optional(),
      warn_at: z.array(DecimalAmountSchema).optional(),
      per_unit: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("rate"),
      limit: z.number().int().positive(),
      window: z.enum(["second", "minute", "hour", "day"]),
      burst: z.number().int().nonnegative().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("credit"),
      amount: DecimalAmountSchema,
      grant: z.enum(["once", "per_period"]),
      period: z.enum(["day", "week", "month"]).optional(),
      rollover: z.object({ enabled: z.boolean(), max: DecimalAmountSchema.optional() }).strict().optional(),
      expires_after_days: z.number().int().positive().optional(),
      per_unit: z.boolean().optional(),
    })
    .strict(),
]);

/** application/usecases/feature/feature.create.useCase.ts, without `account_id` (it is a query parameter). */
export const FeatureCreateBodySchema = z.object({
  lookup_key: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9][a-z0-9_.-]*$/),
  name: z.string().min(1),
  description: z.string().nullable().default(null),
  type: z.enum(CC_ENUMS.featureType),
  aggregation: z.enum(CC_ENUMS.featureAggregation).optional(),
  config_kind: z.enum(CC_ENUMS.featureConfigKind).nullable().default(null),
  allowed_values: z.array(z.union([z.string(), z.number(), z.boolean()])).nullable().default(null),
  unit_label: z.string().min(1).nullable().default(null),
  meter_id: z.string().min(1).nullable().default(null),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

/** application/usecases/feature/feature.update.useCase.ts (`patch`) */
export const FeatureUpdateBodySchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  aggregation: z.enum(CC_ENUMS.featureAggregation).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  type: z.enum(CC_ENUMS.featureType).optional(),
  meter_id: z.string().min(1).nullable().optional(),
});

/** infrastructure/in/http/schemas/feature/{create,get,update,archive}.schema.ts */
export const FeatureAccountQuerySchema = z.object({ account_id: z.string().optional() });

/** infrastructure/in/http/schemas/feature/list.schema.ts */
export const FeatureListQuerySchema = z.object({
  account_id: z.string().optional(),
  lookup_key: z.string().min(1).optional(),
  type: z.enum(CC_ENUMS.featureType).optional(),
  status: z.enum(CC_ENUMS.featureStatus).optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

/** domain/entity.ts + infrastructure/in/http/dtos/feature.dto.ts */
export const FeatureDtoSchema = z.object({
  id: z.string(),
  account_id: z.string(),
  lookup_key: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  type: z.enum(CC_ENUMS.featureType),
  aggregation: z.enum(CC_ENUMS.featureAggregation),
  config_kind: z.enum(CC_ENUMS.featureConfigKind).nullable(),
  allowed_values: z.array(z.union([z.string(), z.number(), z.boolean()])).nullable(),
  unit_label: z.string().nullable(),
  meter_id: z.string().nullable(),
  status: z.enum(CC_ENUMS.featureStatus),
  metadata: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  updated_at: z.string(),
});

export const ProductFeatureDtoSchema = z.object({
  id: z.string(),
  account_id: z.string(),
  product_id: z.string(),
  price_id: z.string().nullable(),
  feature_id: z.string(),
  value: EntitlementValueSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

/** infrastructure/in/http/schemas/product-feature/*.schema.ts */
export const ProductFeatureUpsertBodySchema = z.object({
  price_id: z.string().min(1).nullable().optional(),
  value: EntitlementValueSchema,
});
export const ProductFeatureRemoveQuerySchema = z.object({
  account_id: z.string().optional(),
  price_id: z.string().min(1).optional(),
});

/* ---------- payment links (billing/src/payment-links/infrastructure/adapters/in/http) ---------- */

const zBigIntFromString = z
  .string()
  .regex(/^\d+$/)
  .transform((v) => BigInt(v));
const zPositiveBigInt = zBigIntFromString.refine((v) => v > 0n);

/** schemas/payment-link/create.schema.ts (the cross-field rules are in the SDK superRefine and in the unit tests) */
export const PaymentLinkCreateBodySchema = z.object({
  name: z.string().min(1).max(255),
  currency,
  amount_mode: z.enum(CC_ENUMS.amountMode),
  fixed_amount: zPositiveBigInt.optional(),
  customer_input_min: zBigIntFromString.refine((v) => v >= 0n).optional(),
  customer_input_max: zPositiveBigInt.optional(),
  customer_input_preset: zPositiveBigInt.optional(),
  collect_address: z.enum(CC_ENUMS.collectAddress).default("NONE"),
  collect_phone: z.boolean().default(false),
  after_completion_type: z.enum(CC_ENUMS.afterCompletion).default("HOSTED_PAGE"),
  after_completion_url: z.string().optional(),
  after_completion_message: z.string().optional(),
  expires_at: z
    .string()
    .datetime()
    .transform((v) => new Date(v))
    .refine((d) => d > new Date())
    .optional()
    .nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export const PaymentLinkCreateQuerySchema = z.object({ account_id: z.string().optional() });

/** schemas/payment-link/update.schema.ts */
export const PaymentLinkUpdateBodySchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
    currency: currency.optional(),
    amount_mode: z.enum(CC_ENUMS.amountMode).optional(),
    fixed_amount: zPositiveBigInt.optional(),
    customer_input_min: zBigIntFromString.refine((v) => v >= 0n).nullable().optional(),
    customer_input_max: zPositiveBigInt.nullable().optional(),
    customer_input_preset: zPositiveBigInt.optional(),
    collect_address: z.enum(CC_ENUMS.collectAddress).optional(),
    after_completion_type: z.enum(CC_ENUMS.afterCompletion).optional(),
    after_completion_url: z.string().optional().nullable(),
    after_completion_message: z.string().optional().nullable(),
    expires_at: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .refine((d) => d > new Date())
      .optional()
      .nullable(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    collect_phone: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (Object.values(data).every((v) => v === undefined)) ctx.addIssue({ code: "custom", message: "empty" });
  });

export const PaymentLinkListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

/** schemas/payment-link/open.schema.ts */
export const PaymentLinkOpenBodySchema = z
  .object({ checkout_base_url: z.url().optional() })
  .optional()
  .default({});

/** dtos/payment-link.dto.ts */
export const PaymentLinkDtoSchema = z.looseObject({
  object: z.literal("payment_link"),
  id: z.string(),
  account_id: z.string(),
  name: z.string(),
  status: z.enum(CC_ENUMS.paymentLinkStatus),
  currency,
  amount_mode: z.enum(CC_ENUMS.amountMode),
  fixed_amount: z.number().nullable().optional(),
  customer_input_min: z.number().nullable().optional(),
  customer_input_max: z.number().nullable().optional(),
  customer_input_preset: z.number().nullable().optional(),
  collect_address: z.enum(CC_ENUMS.collectAddress),
  collect_phone: z.boolean(),
  after_completion_type: z.enum(CC_ENUMS.afterCompletion),
  after_completion_url: z.string().nullable().optional(),
  after_completion_message: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  updated_at: z.string(),
  line_items: z
    .array(
      z.looseObject({
        object: z.literal("payment_link_line_item"),
        id: z.string(),
        payment_link_id: z.string(),
        product_id: z.string().nullable().optional(),
        price_id: z.string().nullable().optional(),
        name: z.string(),
        description: z.string().nullable().optional(),
        unit_amount: z.number(),
        currency,
        quantity: z.number(),
        display_order: z.number(),
        created_at: z.string(),
      }),
    )
    .optional(),
  custom_fields: z
    .array(
      z.looseObject({
        object: z.literal("payment_link_custom_field"),
        id: z.string(),
        payment_link_id: z.string(),
        key: z.string(),
        label: z.string(),
        type: z.enum(CC_ENUMS.customFieldType),
        required: z.boolean(),
        placeholder: z.string().nullable().optional(),
        display_order: z.number(),
      }),
    )
    .optional(),
});

/** dtos/payment-link-stats.dto.ts */
export const PaymentLinkStatsDtoSchema = z.object({
  object: z.literal("payment_link_stats"),
  payment_link_id: z.string(),
  total_payments: z.number().int().nonnegative(),
  successful_payments: z.number().int().nonnegative(),
  failed_payments: z.number().int().nonnegative(),
  pending_payments: z.number().int().nonnegative(),
  success_rate: z.number().nonnegative(),
  revenue_by_currency: z.array(z.object({ currency: z.string(), amount_minor: z.string() })),
  recent_payments: z.array(
    z.object({
      id: z.string(),
      amount_minor: z.string(),
      currency: z.string(),
      status: z.string(),
      checkout_session_id: z.string().nullable(),
      customer_label: z.string().nullable(),
      created_at: z.string(),
    }),
  ),
});

/** schemas/payment-link/open.schema.ts (response) */
export const PaymentLinkOpenResultDtoSchema = z.object({
  checkout_session: CheckoutSessionFullDtoSchema,
  redirect_url: z.string().url(),
});
