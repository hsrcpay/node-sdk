/**
 * Verbatim copies of the backend schemas of the customers group that `backend-schemas.more.ts` (customers) and
 * `backend-schemas.billing.ts` (disputes) do not hold yet: payment methods, customer credits and entitlements.
 * Sources (all under `packages/core/`):
 * - payment methods: `payments/src/payment-methods/infrastructure/in/http/{schemas,dtos}`, `.../domain/details.ts`,
 *   `.../domain/entity.ts` (`PaymentMethodSavePreferenceSchema`), enums from `packages/provider-specs/src/model/method.ts`;
 * - customer credits: `billing/src/customer-credits/infrastructure/in/http/{schemas,dtos}`, `.../domain/entity.ts`;
 * - entitlements: `billing/src/entitlements/infrastructure/in/http/{schemas,dtos}`, the use case base schemas they
 *   reuse, `billing/src/features/domain/entitlement-value.schema.ts`.
 * Keep them in step with the backend; the contract tests trust these copies.
 */
import { z } from "zod";
import { BACKEND_ENUMS } from "./backend-schemas";

export const CUSTOMERS_ENUMS = {
  methodKind: ["card", "wallet", "bank_debit", "bank_transfer", "crypto"],
  cardNetwork: ["visa", "mastercard", "troy", "amex", "discover", "maestro", "unionpay", "diners", "jcb"],
  cardFunding: ["credit", "debit", "prepaid"],
  walletBrand: ["cash_app_pay", "papara", "paypal"],
  bankDebitScheme: ["sepa", "ach"],
  bankTransferRail: ["eft", "fast", "swift"],
  paymentMethodStatus: ["ACTIVE", "INACTIVE"],
  creditTransactionType: ["ISSUE", "APPLY", "ADJUST"],
  creditReason: ["PRORATION_DOWNGRADE", "PRORATION_CANCELLATION", "MANUAL", "INVOICE_APPLY", "PENDING_INVOICE_ITEMS"],
  grantMode: ["add", "replace"],
  entitlementSourceType: ["subscription_item", "grant"],
  entitlementCheckCode: ["not_entitled", "limit_reached", "rate_limited", "insufficient_credits"],
  creditLedgerEntryType: ["GRANT", "CONSUME", "EXPIRE", "ROLLOVER", "ADJUST"],
} as const;

const currency = z.enum(BACKEND_ENUMS.currency);
const instant = z.string();

/* ---------- payment methods ---------- */

const CardNetworkSchema = z.enum(CUSTOMERS_ENUMS.cardNetwork);
const WalletBrandSchema = z.enum(CUSTOMERS_ENUMS.walletBrand);
const lowerToken = z.string().regex(/^[a-z0-9_]+$/);

const CardPublicDetailsSchema = z.strictObject({
  brand: CardNetworkSchema.nullable(),
  acceptance_networks: z.array(CardNetworkSchema),
  funding: z.enum(CUSTOMERS_ENUMS.cardFunding).nullable(),
  issuer: z.string().nullable(),
  iin: z.number().int().nullable(),
  exp_month: z.number().int().nullable(),
  exp_year: z.number().int().nullable(),
  holder_name_masked: z.string().nullable(),
});

const WalletDetailsSchema = z.strictObject({ brand: WalletBrandSchema, masked_handle: z.string().nullable() });

const BankDebitDetailsSchema = z.strictObject({
  scheme: z.enum(CUSTOMERS_ENUMS.bankDebitScheme),
  bank_name: z.string().nullable(),
  account_holder_masked: z.string().nullable(),
  mandate_reference: z.string().nullable(),
});

const BankTransferDetailsSchema = z.strictObject({
  rail: z.enum(CUSTOMERS_ENUMS.bankTransferRail),
  bank_name: z.string().nullable(),
  account_holder_masked: z.string().nullable(),
});

const CryptoDetailsSchema = z.strictObject({
  asset: lowerToken,
  network: lowerToken,
  payer_address: z.string().nullable(),
  refund_address: z.string().nullable(),
});

const PaymentMethodPublicDetailsSchema = z.union([
  CardPublicDetailsSchema,
  WalletDetailsSchema,
  BankDebitDetailsSchema,
  BankTransferDetailsSchema,
  CryptoDetailsSchema,
]);

const PaymentMethodSavePreferenceSchema = z
  .object({
    requested: z.boolean().optional(),
    affected: z.boolean().optional(),
    planned: z.boolean().optional(),
    failed: z.boolean().optional(),
    error: z.string().optional(),
  })
  .passthrough();

export const PaymentMethodPublicDtoSchema = z.looseObject({
  object: z.literal("payment_method"),
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string().nullable(),
  kind: z.enum(CUSTOMERS_ENUMS.methodKind),
  method_key: z.string(),
  display_brand: z.string().nullable(),
  display_suffix: z.string().nullable(),
  status: z.enum(CUSTOMERS_ENUMS.paymentMethodStatus),
  is_guest: z.boolean(),
  country: z.string().nullable(),
  details: PaymentMethodPublicDetailsSchema,
  save_preference: PaymentMethodSavePreferenceSchema.optional(),
  fingerprint: z.string().nullable(),
  second_fingerprint: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  deleted: z.boolean(),
  created_at: instant,
  updated_at: instant,
});

export const PaymentMethodListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
  customer_id: z.string().optional(),
});

const paymentMethodBodyBase = {
  account_id: z.string().optional(),
  customer_id: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
};

/** HTTP schema plus the use case's `CreatePaymentMethodCommandContract` (strict). */
export const PaymentMethodCreateBodySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...paymentMethodBodyBase,
    kind: z.literal("wallet"),
    brand: WalletBrandSchema,
    handle: z.string().max(254).optional(),
    cashtag: z.string().max(21).optional(),
  }),
  z.strictObject({
    ...paymentMethodBodyBase,
    kind: z.literal("crypto"),
    asset: z.string().min(1).max(32),
    network: z.string().min(1).max(32),
    payer_address: z.string().max(128).optional(),
    refund_address: z.string().max(128).optional(),
  }),
]);

export const PaymentMethodAttachBodySchema = z.object({ customer_id: z.string() });
export const PaymentMethodDetachBodySchema = z.object({});

/* ---------- customer credits ---------- */

export const CustomerCreditIssueBodySchema = z.object({
  currency,
  amount: z.coerce.bigint(),
  reason: z.enum(CUSTOMERS_ENUMS.creditReason),
  subscription_change_id: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const CustomerCreditApplyBodySchema = z.object({
  invoice_id: z.string(),
  max_amount: z.coerce.bigint().optional(),
});

export const CustomerCreditAdjustBodySchema = z.object({
  currency,
  amount: z.coerce.bigint(),
  reason: z.enum(CUSTOMERS_ENUMS.creditReason).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const CustomerCreditBalanceQuerySchema = z.object({ currency: currency.optional() });

export const CustomerCreditListQuerySchema = z.object({
  currency: currency.optional(),
  type: z.enum(CUSTOMERS_ENUMS.creditTransactionType).optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

export const CustomerCreditBalanceDtoSchema = z.object({
  id: z.string(),
  customer_id: z.string(),
  currency,
  amount: z.string(),
  created_at: instant,
  updated_at: instant,
});

export const CustomerCreditTransactionDtoSchema = z.object({
  id: z.string(),
  customer_id: z.string(),
  credit_balance_id: z.string(),
  currency,
  amount: z.string(),
  type: z.enum(CUSTOMERS_ENUMS.creditTransactionType),
  reason: z.enum(CUSTOMERS_ENUMS.creditReason).nullable(),
  subscription_change_id: z.string().nullable(),
  invoice_id: z.string().nullable(),
  invoice_line_item_id: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  created_at: instant,
});

/* ---------- entitlements ---------- */

const NON_NEGATIVE_DECIMAL_PATTERN = /^\d+(\.\d{1,9})?$/;
const DecimalAmountSchema = z.string().refine((text) => NON_NEGATIVE_DECIMAL_PATTERN.test(text));
const LimitSchema = z.union([z.number().int().nonnegative(), z.literal("unlimited")]);
const MeteredLimitSchema = z.union([z.literal("unlimited"), DecimalAmountSchema]);
const ConfigValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);

export const EntitlementValueSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("boolean") }).strict(),
  z.object({ type: z.literal("config"), value: ConfigValueSchema }).strict(),
  z.object({ type: z.literal("capacity"), limit: LimitSchema, per_unit: z.boolean().optional() }).strict(),
  z
    .object({
      type: z.literal("metered"),
      limit: MeteredLimitSchema,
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

const accountQuery = z.object({ account_id: z.string().optional() });
export const EntitlementAccountQuerySchema = accountQuery;

/** `CheckEntitlementBaseSchema.omit({ account_id })` and its refine. */
export const EntitlementCheckBodySchema = z
  .object({
    customer_id: z.string().min(1).nullable().default(null),
    customer_external_reference: z.string().min(1).nullable().default(null),
    lookup_key: z.string().min(1),
    quantity: z.number().int().positive().default(1),
    current_usage: z.number().int().nonnegative().nullable().default(null),
    consume: z.boolean().default(false),
    idempotency_key: z.string().min(1).max(255).nullable().default(null),
  })
  .refine((command) => (command.customer_id === null) !== (command.customer_external_reference === null));

/** `CreateGrantBaseSchema.omit({ account_id, customer_id })` and its refine. */
export const GrantCreateBodySchema = z
  .object({
    feature_id: z.string().min(1),
    value: EntitlementValueSchema,
    mode: z.enum(CUSTOMERS_ENUMS.grantMode).default("add"),
    reason: z.string().min(1).nullable().default(null),
    starts_at: z.coerce.date().nullable().default(null),
    expires_at: z.coerce.date().nullable().default(null),
  })
  .refine((command) => command.starts_at === null || command.expires_at === null || command.expires_at > command.starts_at);

export const GrantListQuerySchema = z.object({
  account_id: z.string().optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

export const CreditLedgerListQuerySchema = z.object({
  account_id: z.string().optional(),
  feature: z.string().min(1).optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().max(100).optional(),
});

/** `AdjustCreditBaseSchema.omit({ account_id, customer_id })`. */
export const CreditLedgerAdjustBodySchema = z.object({
  feature: z.string().min(1),
  amount: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
  idempotency_key: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
});

export const CustomerEntitlementGrantDtoSchema = z.object({
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string(),
  feature_id: z.string(),
  value: EntitlementValueSchema,
  mode: z.enum(CUSTOMERS_ENUMS.grantMode),
  reason: z.string().nullable(),
  starts_at: instant,
  expires_at: instant.nullable(),
  created_by: z.string().nullable(),
  created_at: instant,
  updated_at: instant,
});

export const CreditLedgerEntryDtoSchema = z.object({
  id: z.string(),
  account_id: z.string(),
  customer_id: z.string(),
  feature_id: z.string(),
  type: z.enum(CUSTOMERS_ENUMS.creditLedgerEntryType),
  amount: z.string(),
  period_start: instant.nullable(),
  expires_at: instant.nullable(),
  source_type: z.string(),
  source_id: z.string().nullable(),
  idempotency_key: z.string(),
  created_at: instant,
});

/**
 * `ResolvedEntitlementDtoSchema`. `feature` is the features module's `FeatureDtoSchema`, which belongs to another
 * group; only the fields this group reads are checked here.
 */
export const ResolvedEntitlementDtoSchema = z.object({
  feature: z.looseObject({ id: z.string(), lookup_key: z.string() }),
  effective: EntitlementValueSchema,
  sources: z.array(z.object({ type: z.enum(CUSTOMERS_ENUMS.entitlementSourceType), id: z.string(), value: EntitlementValueSchema })),
});

export const EntitlementCheckResponseDtoSchema = z.object({
  allowed: z.boolean(),
  code: z.enum(CUSTOMERS_ENUMS.entitlementCheckCode).optional(),
  effective: EntitlementValueSchema.nullable(),
  usage: z.union([z.number(), z.string()]).nullable(),
  warning: z.enum(["overage", "near_limit"]).optional(),
});

export const CreditAdjustmentDtoSchema = z.object({
  entries: z.array(
    z.object({
      id: z.string(),
      amount: z.string(),
      source_id: z.string().nullable(),
      idempotency_key: z.string(),
      created_at: instant,
    }),
  ),
  balance: z.string(),
  replayed: z.boolean(),
});
