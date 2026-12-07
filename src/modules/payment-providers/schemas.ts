import { z } from "zod";
import { IdSchema, PageParamsSchema } from "../../core/schemas";

/** Kind of a payment method a provider supports. */
export const PaymentProviderMethodKind = {
  CARD: "card",
  WALLET: "wallet",
  BANK_DEBIT: "bank_debit",
  BANK_TRANSFER: "bank_transfer",
  CRYPTO: "crypto",
} as const;
export const PaymentProviderMethodKindSchema = z.enum(PaymentProviderMethodKind);
export type PaymentProviderMethodKind = z.infer<typeof PaymentProviderMethodKindSchema>;

/** Environment a provider runs in. */
export const PaymentProviderEnvironment = { PRODUCTION: "production", SANDBOX: "sandbox" } as const;
export const PaymentProviderEnvironmentSchema = z.enum(PaymentProviderEnvironment);
export type PaymentProviderEnvironment = z.infer<typeof PaymentProviderEnvironmentSchema>;

/* ---------- responses ---------- */

/** One credentials or options field of a provider. */
export const PaymentProviderFieldSchema = z.looseObject({
  /** Key of the field in `credentials` or `options`. */
  key: z.string(),
  label: z.string(),
  /** A secret value is never returned: configs show it masked. */
  secret: z.boolean(),
  required: z.boolean(),
  help_text: z.string().nullable(),
  placeholder: z.string().nullable(),
  order: z.number().nullable(),
});
export type PaymentProviderField = z.infer<typeof PaymentProviderFieldSchema>;

/**
 * A provider of the catalog. The method data lives on the provider: `method_kinds`, `method_keys` and `capabilities`.
 * Connect a provider with `paymentProviderConfigs.create`, using `identifier` as `provider_identifier`.
 */
export const PaymentProviderSchema = z.looseObject({
  object: z.literal("payment_provider"),
  /** Stable identifier, for example `stripe`. Path parameter of `retrieve`. */
  identifier: z.string(),
  name: z.string(),
  /** Several identifiers can share one family. */
  family: z.string(),
  /** `"global"` for a provider that serves every country, otherwise ISO 3166-1 alpha-2 codes. */
  countries: z.union([z.literal("global"), z.array(z.string())]),
  /** Values of `PaymentProviderEnvironment`. */
  environments: z.array(z.string()),
  /** Hash of the provider definition. Configs record the hash they were written against. */
  definition_hash: z.string(),
  credentials_fields: z.array(PaymentProviderFieldSchema),
  options_fields: z.array(PaymentProviderFieldSchema),
  /** JSON Schema of `credentials`. */
  credentials_schema: z.record(z.string(), z.unknown()).nullable(),
  /** JSON Schema of `options`. */
  options_schema: z.record(z.string(), z.unknown()).nullable(),
  /** How the provider sends notifications back. */
  ingest: z.record(z.string(), z.unknown()),
  /** Values of `PaymentProviderMethodKind`. */
  method_kinds: z.array(z.string()),
  /** For example `card:visa` or `wallet:cash_app_pay`. */
  method_keys: z.array(z.string()),
  /** Everything the provider can do, per method. Amounts in it (`amountMinor`) are decimal strings. */
  capabilities: z.array(z.unknown()),
  /** Starting point of a config's `allowed_capabilities`: only the card flows the provider gives to every merchant. */
  suggested_allowed_capabilities: z.array(z.unknown()),
});
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;

/* ---------- request parameters ---------- */

/**
 * The catalog mode. `account_id` (a test account is sandbox) and `sandbox_mode` do the same job and the API refuses
 * both together. With neither, providers of every environment are returned.
 */
const catalogMode = {
  account_id: IdSchema.optional(),
  /** `true` sandbox providers only, `false` production only. Sent as the string `"true"` or `"false"`. */
  sandbox_mode: z.boolean().optional(),
};

const refineCatalogMode = (value: { account_id?: string | undefined; sandbox_mode?: boolean | undefined }, ctx: z.RefinementCtx) => {
  if (value.account_id !== undefined && value.sandbox_mode !== undefined) {
    ctx.addIssue({ code: "custom", path: ["sandbox_mode"], message: "send either account_id or sandbox_mode, not both" });
  }
};

export const ListPaymentProvidersParamsSchema = PageParamsSchema.extend({
  ...catalogMode,
  /** Matches identifier, name, family and method keys. */
  query: z.string().optional(),
  method_kind: PaymentProviderMethodKindSchema.optional(),
  /** For example `card:visa`. */
  method_key: z.string().optional(),
  /** Providers that serve this country or every country. */
  country: z.string().optional(),
}).superRefine(refineCatalogMode);
export type ListPaymentProvidersParams = z.input<typeof ListPaymentProvidersParamsSchema>;

export const RetrievePaymentProviderParamsSchema = z.strictObject(catalogMode).superRefine(refineCatalogMode);
export type RetrievePaymentProviderParams = z.input<typeof RetrievePaymentProviderParamsSchema>;
