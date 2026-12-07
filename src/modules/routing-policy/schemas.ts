import { z } from "zod";
import { CurrencySchema, IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";
import {
  CardAuthenticationSchema,
  PaymentCaptureSchema,
  PaymentChannelSchema,
  PaymentReuseSchema,
  PreferredMethodKindSchema,
} from "../payments/schemas";
import { RoutingExecutionStepSchema, RoutingRejectedConfigSchema } from "../routing-plans/schemas";

export const RoutingPolicyStatus = { ACTIVE: "active", ARCHIVED: "archived" } as const;
export const RoutingPolicyStatusSchema = z.enum(RoutingPolicyStatus);
export type RoutingPolicyStatus = z.infer<typeof RoutingPolicyStatusSchema>;

/** How a rule orders its configs: as listed, cheapest first, or by `weights`. */
export const RoutingPolicyStrategy = { ORDERED: "ordered", CHEAPEST: "cheapest", WEIGHTED: "weighted" } as const;
export const RoutingPolicyStrategySchema = z.enum(RoutingPolicyStrategy);
export type RoutingPolicyStrategy = z.infer<typeof RoutingPolicyStrategySchema>;

/** Countries a rule or a simulation sample can name. */
export const RoutingPolicyCountry = { US: "US", TR: "TR" } as const;
export const RoutingPolicyCountrySchema = z.enum(RoutingPolicyCountry);
export type RoutingPolicyCountry = z.infer<typeof RoutingPolicyCountrySchema>;

/** Which policy a simulation ran: the candidate `rules` of the request, the active policy, or none (autopilot). */
export const RoutingPolicySource = { CANDIDATE: "candidate", ACTIVE: "active", NONE: "none" } as const;
export const RoutingPolicySourceSchema = z.enum(RoutingPolicySource);
export type RoutingPolicySource = z.infer<typeof RoutingPolicySourceSchema>;

/** What decided the order in a simulation. Lowercase, unlike `RoutingOrigin` on payments and plans. */
export const RoutingSimulationOrigin = { AUTOPILOT: "autopilot", POLICY: "policy", PINNED: "pinned" } as const;
export const RoutingSimulationOriginSchema = z.enum(RoutingSimulationOrigin);
export type RoutingSimulationOrigin = z.infer<typeof RoutingSimulationOriginSchema>;

export const RoutingSampleCardNetwork = {
  VISA: "visa",
  MASTERCARD: "mastercard",
  TROY: "troy",
  AMEX: "amex",
  DISCOVER: "discover",
  MAESTRO: "maestro",
  UNIONPAY: "unionpay",
  DINERS: "diners",
  JCB: "jcb",
} as const;
export const RoutingSampleCardNetworkSchema = z.enum(RoutingSampleCardNetwork);
export type RoutingSampleCardNetwork = z.infer<typeof RoutingSampleCardNetworkSchema>;

export const RoutingSampleCardFunding = { CREDIT: "credit", DEBIT: "debit", PREPAID: "prepaid" } as const;
export const RoutingSampleCardFundingSchema = z.enum(RoutingSampleCardFunding);
export type RoutingSampleCardFunding = z.infer<typeof RoutingSampleCardFundingSchema>;

export const RoutingSampleThreeDs = { ENROLLED: "enrolled", NOT_ENROLLED: "not_enrolled", UNKNOWN: "unknown" } as const;
export const RoutingSampleThreeDsSchema = z.enum(RoutingSampleThreeDs);
export type RoutingSampleThreeDs = z.infer<typeof RoutingSampleThreeDsSchema>;

export const RoutingSampleTokenSource = { NONE: "none", APPLE_PAY: "apple_pay", GOOGLE_PAY: "google_pay" } as const;
export const RoutingSampleTokenSourceSchema = z.enum(RoutingSampleTokenSource);
export type RoutingSampleTokenSource = z.infer<typeof RoutingSampleTokenSourceSchema>;

/* ---------- responses ---------- */

/** One finding of a rule list. `path` points into the request body, for example `rules[2].then.configIds[0]`. */
export const RoutingPolicyIssueSchema = z.looseObject({ path: z.string(), code: z.string(), message: z.string() });
export type RoutingPolicyIssue = z.infer<typeof RoutingPolicyIssueSchema>;

const rangeOf = <T extends z.ZodType>(value: T) => z.looseObject({ min: value.optional(), max: value.optional() });

/** Conditions of a stored rule (camelCase). Amounts come back as decimal strings. Empty = catch-all. */
export const RoutingPolicyRuleConditionsSchema = z.looseObject({
  methodKinds: z.array(z.string()).optional(),
  methodKeys: z.array(z.string()).optional(),
  currencies: z.array(z.string()).optional(),
  amountMinor: rangeOf(z.string()).optional(),
  cardNetworks: z.array(z.string()).optional(),
  cardCountries: z.array(z.string()).optional(),
  issuers: z.array(z.string()).optional(),
  binRanges: z.array(z.looseObject({ from: z.string(), to: z.string() })).optional(),
  installments: rangeOf(z.number()).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});
export type RoutingPolicyRuleConditions = z.infer<typeof RoutingPolicyRuleConditionsSchema>;

/** What a stored rule does: the configs, the strategy and, for `weighted`, the weights. */
export const RoutingPolicyRuleTargetSchema = z.looseObject({
  configIds: z.array(z.string()),
  strategy: RoutingPolicyStrategySchema,
  weights: z.record(z.string(), z.number()).optional(),
});
export type RoutingPolicyRuleTarget = z.infer<typeof RoutingPolicyRuleTargetSchema>;

export const RoutingPolicyRuleSchema = z.looseObject({
  object: z.literal("routing_policy_rule"),
  id: z.string(),
  /** 1-based position in the list; lower runs first. */
  priority: z.number(),
  when: RoutingPolicyRuleConditionsSchema,
  then: RoutingPolicyRuleTargetSchema,
});
export type RoutingPolicyRule = z.infer<typeof RoutingPolicyRuleSchema>;

/** One version of the account routing policy, with its rules in priority order. */
export const RoutingPolicySchema = z.looseObject({
  object: z.literal("routing_policy"),
  id: z.string(),
  account_id: z.string(),
  version: z.number(),
  status: RoutingPolicyStatusSchema,
  /** Opaque flow editor state, returned as it was saved. */
  layout: z.unknown().nullable(),
  created_by: z.string().nullable(),
  created_at: InstantSchema,
  rules: z.array(RoutingPolicyRuleSchema),
});
export type RoutingPolicy = z.infer<typeof RoutingPolicySchema>;

/** One entry of the version history (without rules). */
export const RoutingPolicyVersionSchema = z.looseObject({
  object: z.literal("routing_policy_version"),
  id: z.string(),
  version: z.number(),
  status: RoutingPolicyStatusSchema,
  created_by: z.string().nullable(),
  created_at: InstantSchema,
  rule_count: z.number(),
});
export type RoutingPolicyVersion = z.infer<typeof RoutingPolicyVersionSchema>;

/** Result of `save`: the new active version and the warnings of its rules (errors reject the save with 422). */
export const SavedRoutingPolicySchema = z.looseObject({
  policy: RoutingPolicySchema,
  warnings: z.array(RoutingPolicyIssueSchema),
});
export type SavedRoutingPolicy = z.infer<typeof SavedRoutingPolicySchema>;

/** Result of `disable`. `policy_id` and `version` are null when no policy was active. */
export const DisabledRoutingPolicySchema = z.looseObject({
  disabled: z.boolean(),
  policy_id: z.string().nullable(),
  version: z.number().nullable(),
});
export type DisabledRoutingPolicy = z.infer<typeof DisabledRoutingPolicySchema>;

/** Result of `simulate`: the steps the real resolver would run, in order, and the configs it left out. */
export const RoutingSimulationSchema = z.looseObject({
  policy_source: RoutingPolicySourceSchema,
  routing_origin: RoutingSimulationOriginSchema,
  steps: z.array(RoutingExecutionStepSchema),
  rejected: z.array(RoutingRejectedConfigSchema),
  /** Warnings of the candidate `rules`. */
  warnings: z.array(RoutingPolicyIssueSchema),
});
export type RoutingSimulation = z.infer<typeof RoutingSimulationSchema>;

/* ---------- request parameters ---------- */

/** Minor units: a non-negative integer, or the same as a decimal string. */
const minorAmountInput = z.union([z.string().regex(/^\d+$/, "must be a non-negative integer string"), z.number().int().nonnegative()]);

/** Rule conditions as written (camelCase). Every condition is optional; a rule without any matches every payment. */
export const RoutingPolicyConditionsParamsSchema = z.strictObject({
  methodKinds: z.array(PreferredMethodKindSchema).min(1).optional(),
  /** For example `card:visa`, `wallet:cash_app_pay`. */
  methodKeys: z.array(z.string()).min(1).optional(),
  currencies: z.array(CurrencySchema).min(1).optional(),
  amountMinor: z.strictObject({ min: minorAmountInput.optional(), max: minorAmountInput.optional() }).optional(),
  cardNetworks: z.array(z.string()).min(1).optional(),
  cardCountries: z.array(RoutingPolicyCountrySchema).min(1).optional(),
  issuers: z.array(z.string()).min(1).optional(),
  binRanges: z.array(z.strictObject({ from: z.string(), to: z.string() })).min(1).optional(),
  installments: z.strictObject({ min: z.number().int().optional(), max: z.number().int().optional() }).optional(),
  /** Metadata values the payment must carry (strings). */
  metadata: z.record(z.string(), z.string()).optional(),
});
export type RoutingPolicyConditionsParams = z.input<typeof RoutingPolicyConditionsParamsSchema>;

export const RoutingPolicyTargetParamsSchema = z.strictObject({
  /** Configs of the rule, in order for `ordered`. */
  configIds: z.array(z.string()).min(1),
  strategy: RoutingPolicyStrategySchema,
  /** `weighted` only: config id to a weight of at least 0. */
  weights: z.record(z.string(), z.number().nonnegative()).optional(),
});
export type RoutingPolicyTargetParams = z.input<typeof RoutingPolicyTargetParamsSchema>;

/** One rule as written. Its position in the list is its priority. */
export const RoutingPolicyRuleParamsSchema = z.strictObject({
  when: RoutingPolicyConditionsParamsSchema.optional(),
  then: RoutingPolicyTargetParamsSchema,
});
export type RoutingPolicyRuleParams = z.input<typeof RoutingPolicyRuleParamsSchema>;

/** `account_id` goes in the query and defaults to the account of the API key. */
export const RetrieveRoutingPolicyParamsSchema = z.strictObject({ account_id: IdSchema.optional() });
export type RetrieveRoutingPolicyParams = z.input<typeof RetrieveRoutingPolicyParamsSchema>;

export const DisableRoutingPolicyParamsSchema = RetrieveRoutingPolicyParamsSchema;
export type DisableRoutingPolicyParams = z.input<typeof DisableRoutingPolicyParamsSchema>;

export const RetrieveRoutingPolicyVersionParamsSchema = RetrieveRoutingPolicyParamsSchema;
export type RetrieveRoutingPolicyVersionParams = z.input<typeof RetrieveRoutingPolicyVersionParamsSchema>;

export const ListRoutingPolicyVersionsParamsSchema = PageParamsSchema.extend({ account_id: IdSchema.optional() });
export type ListRoutingPolicyVersionsParams = z.input<typeof ListRoutingPolicyVersionsParamsSchema>;

export const SaveRoutingPolicyParamsSchema = z.strictObject({
  /** The full rule list in priority order; it replaces the current one. */
  rules: z.array(RoutingPolicyRuleParamsSchema),
  /** Opaque flow editor positions, stored as sent (at most 256 KB). */
  layout: z.unknown().optional(),
  account_id: IdSchema.optional(),
});
export type SaveRoutingPolicyParams = z.input<typeof SaveRoutingPolicyParamsSchema>;

export const RoutingSampleCardSchema = z.strictObject({
  kind: z.literal("card"),
  brand: RoutingSampleCardNetworkSchema,
  /** Other networks that can process the card (co-badge). */
  acceptance_networks: z.array(RoutingSampleCardNetworkSchema).optional(),
  /** Defaults to `credit`. */
  funding: RoutingSampleCardFundingSchema.optional(),
  /** Issuer country. */
  country: RoutingPolicyCountrySchema.nullable().optional(),
  issuer: z.string().nullable().optional(),
  bin: z.string().regex(/^\d{1,19}$/, "must be 1 to 19 digits").nullable().optional(),
  /** Defaults to `unknown`. */
  three_ds: RoutingSampleThreeDsSchema.optional(),
  issuer_requires_three_ds: z.boolean().nullable().optional(),
  /** Defaults to `none`. */
  token_source: RoutingSampleTokenSourceSchema.optional(),
  platform_holds_card_data: z.boolean().optional(),
});
export type RoutingSampleCard = z.input<typeof RoutingSampleCardSchema>;

const lowerToken = z.string().regex(/^[a-z0-9_]+$/, "lowercase letters, digits and underscore only");

/** The method of a sample: card facts, a crypto asset, or the method key of a wallet or bank method. */
export const RoutingSampleMethodSchema = z.discriminatedUnion("kind", [
  RoutingSampleCardSchema,
  z.strictObject({ kind: z.literal("crypto"), asset: lowerToken, network: lowerToken }),
  z.strictObject({ kind: z.enum(["wallet", "bank_debit", "bank_transfer"]), method_key: z.string() }),
]);
export type RoutingSampleMethod = z.input<typeof RoutingSampleMethodSchema>;

/** A sample payment for `simulate` (snake_case keys, unlike the rules). */
export const RoutingSimulationSampleSchema = z.strictObject({
  amount_minor: minorAmountInput,
  currency: CurrencySchema,
  method: RoutingSampleMethodSchema,
  customer_country: RoutingPolicyCountrySchema.nullable().optional(),
  installments: z.number().int().min(1).optional(),
  preferences: z
    .strictObject({
      method_kinds: z.array(PreferredMethodKindSchema).min(1).optional(),
      capture: PaymentCaptureSchema.optional(),
      card_authentication: CardAuthenticationSchema.optional(),
      reuse: PaymentReuseSchema.optional(),
      channel: PaymentChannelSchema.optional(),
      config_ids: z.array(z.string()).min(1).optional(),
    })
    .optional(),
  metadata: z.record(z.string(), z.string()).optional(),
  /** Seed of the `weighted` strategy, so a simulation is reproducible (0 to 4294967295). */
  seed: z.number().int().min(0).max(0xffffffff).optional(),
});
export type RoutingSimulationSample = z.input<typeof RoutingSimulationSampleSchema>;

export const SimulateRoutingPolicyParamsSchema = z.strictObject({
  sample: RoutingSimulationSampleSchema,
  /** Candidate rule list, same shape as `save`. Omitted: the active policy. */
  rules: z.array(RoutingPolicyRuleParamsSchema).optional(),
  account_id: IdSchema.optional(),
});
export type SimulateRoutingPolicyParams = z.input<typeof SimulateRoutingPolicyParamsSchema>;
