import { z } from "zod";
import { CurrencySchema, InstantSchema, MetadataSchema } from "../../core/schemas";

export const AccountCountry = { US: "US", TR: "TR" } as const;
export const AccountCountrySchema = z.enum(AccountCountry);
export type AccountCountry = z.infer<typeof AccountCountrySchema>;

export const AccountTimezone = {
  EUROPE_ISTANBUL: "Europe/Istanbul",
  EUROPE_LONDON: "Europe/London",
  EUROPE_BERLIN: "Europe/Berlin",
  EUROPE_PARIS: "Europe/Paris",
  EUROPE_MOSCOW: "Europe/Moscow",
  AMERICA_NEW_YORK: "America/New_York",
  AMERICA_CHICAGO: "America/Chicago",
  AMERICA_DENVER: "America/Denver",
  AMERICA_LOS_ANGELES: "America/Los_Angeles",
  AMERICA_SAO_PAULO: "America/Sao_Paulo",
  ASIA_TOKYO: "Asia/Tokyo",
  ASIA_SHANGHAI: "Asia/Shanghai",
  ASIA_SINGAPORE: "Asia/Singapore",
  ASIA_DUBAI: "Asia/Dubai",
  ASIA_KOLKATA: "Asia/Kolkata",
  ASIA_BANGKOK: "Asia/Bangkok",
  AUSTRALIA_SYDNEY: "Australia/Sydney",
  AUSTRALIA_MELBOURNE: "Australia/Melbourne",
  AFRICA_JOHANNESBURG: "Africa/Johannesburg",
  AFRICA_CAIRO: "Africa/Cairo",
  PACIFIC_AUCKLAND: "Pacific/Auckland",
  PACIFIC_HONOLULU: "Pacific/Honolulu",
  UTC: "UTC",
} as const;
export const AccountTimezoneSchema = z.enum(AccountTimezone);
export type AccountTimezone = z.infer<typeof AccountTimezoneSchema>;

/* ---------- account ---------- */

export const AccountSchema = z.looseObject({
  object: z.literal("account"),
  id: z.string(),
  workspace_id: z.string().nullable(),
  name: z.string(),
  country: AccountCountrySchema,
  currency: CurrencySchema,
  timezone: z.string(),
  prod_account_id: z.string().nullable(),
  deleted: z.boolean(),
  metadata: z.record(z.string(), z.unknown()),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type Account = z.infer<typeof AccountSchema>;

export const UpdateAccountParamsSchema = z.strictObject({
  name: z.string().optional(),
  country: AccountCountrySchema.optional(),
  currency: CurrencySchema.optional(),
  timezone: AccountTimezoneSchema.optional(),
  /** Merged into the stored metadata: keys you send overwrite, other keys stay. */
  metadata: MetadataSchema.optional(),
});
export type UpdateAccountParams = z.input<typeof UpdateAccountParamsSchema>;

/* ---------- settings ---------- */

export const AccountSettingItemSchema = z.object({
  key: z.string(),
  group: z.string(),
  type: z.string(),
  label: z.string(),
  description: z.string(),
  value: z.unknown(),
  default: z.unknown(),
  is_overridden: z.boolean(),
  schema: z.object({
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().optional(),
    unit: z.string().optional(),
    options: z.array(z.string()).optional(),
  }),
  ceiling: z.number().nullable(),
  /** Sensitive settings cannot be changed with a secret key. See `SENSITIVE_SETTING_KEYS`. */
  sensitive: z.boolean(),
  updated_at: z.string().nullable(),
  updated_by: z.string().nullable(),
  hints: z.record(z.string(), z.unknown()).optional(),
});
export type AccountSettingItem = z.infer<typeof AccountSettingItemSchema>;

export const AccountSettingsSchema = z.looseObject({
  object: z.literal("account_settings"),
  mode: z.enum(["live", "sandbox"]),
  settings: z.array(AccountSettingItemSchema),
});
export type AccountSettings = z.infer<typeof AccountSettingsSchema>;

/**
 * Settings flagged `sensitive` in the platform registry. A secret key never holds `account:settings`
 * `update_sensitive`, so the API refuses changes to these keys with a secret key. The SDK refuses them before sending.
 */
export const SENSITIVE_SETTING_KEYS = [
  "routing.decline_class_overrides",
  "routing.three_ds_verified_non_secure_fallback",
  "payments.auto_reverse_duplicate_success",
  "card_data.cache_ttl",
] as const;

export const UpdateAccountSettingsParamsSchema = z
  .strictObject({
    /** Setting key to new value. `null` resets the key to its default. The whole request is all-or-nothing. */
    changes: z.record(z.string(), z.unknown()),
    /** Setting key to the `updated_at` last read (`null` when not overridden). A mismatch fails with 409. */
    expected: z.record(z.string(), z.string().nullable()).optional(),
  })
  .superRefine((value, ctx) => {
    for (const key of Object.keys(value.changes)) {
      if ((SENSITIVE_SETTING_KEYS as readonly string[]).includes(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["changes", key],
          message: `${key} is sensitive and cannot be changed with a secret key`,
        });
      }
    }
  });
export type UpdateAccountSettingsParams = z.input<typeof UpdateAccountSettingsParamsSchema>;

export const SettingsAuditAction = { UPDATED: "settings.updated", RESET: "settings.reset" } as const;
export const SettingsAuditActionSchema = z.enum(SettingsAuditAction);
export type SettingsAuditAction = z.infer<typeof SettingsAuditActionSchema>;

export const SettingsAuditActorType = { USER: "user", API_KEY: "api_key", SYSTEM: "system" } as const;
export const SettingsAuditActorTypeSchema = z.enum(SettingsAuditActorType);
export type SettingsAuditActorType = z.infer<typeof SettingsAuditActorTypeSchema>;

export const SettingsAuditEntrySchema = z.looseObject({
  object: z.literal("account_audit_log"),
  id: z.string(),
  account_id: z.string(),
  actor_type: SettingsAuditActorTypeSchema,
  actor_id: z.string(),
  action: SettingsAuditActionSchema,
  resource_type: z.literal("account_setting"),
  resource_id: z.string(),
  scope_type: z.string(),
  scope_id: z.string(),
  before: z.unknown(),
  after: z.unknown(),
  request_id: z.string().nullable(),
  created_at: InstantSchema,
});
export type SettingsAuditEntry = z.infer<typeof SettingsAuditEntrySchema>;

export const ListSettingsAuditParamsSchema = z.strictObject({
  /** Only entries for this setting key. */
  key: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  /** Cursor: the `id` of the last entry of the previous page. */
  starting_after: z.string().optional(),
});
export type ListSettingsAuditParams = z.input<typeof ListSettingsAuditParamsSchema>;

/* ---------- activity (audit feed) ---------- */

export const ActivityCategory = { ACCESS: "ACCESS", CHANGE: "CHANGE", SECURITY: "SECURITY", BILLING: "BILLING", SYSTEM: "SYSTEM", ADMIN: "ADMIN" } as const;
export const ActivityCategorySchema = z.enum(ActivityCategory);
export type ActivityCategory = z.infer<typeof ActivityCategorySchema>;

export const ActivityOutcome = { SUCCESS: "SUCCESS", FAILURE: "FAILURE", DENIED: "DENIED" } as const;
export const ActivityOutcomeSchema = z.enum(ActivityOutcome);
export type ActivityOutcome = z.infer<typeof ActivityOutcomeSchema>;

export const ActivitySeverity = { INFO: "INFO", NOTICE: "NOTICE", WARNING: "WARNING", CRITICAL: "CRITICAL" } as const;
export const ActivitySeveritySchema = z.enum(ActivitySeverity);
export type ActivitySeverity = z.infer<typeof ActivitySeveritySchema>;

export const ActivityActorType = {
  USER: "USER",
  API_KEY: "API_KEY",
  PUBLISHABLE_KEY: "PUBLISHABLE_KEY",
  PARTNER: "PARTNER",
  OPERATOR: "OPERATOR",
  SYSTEM: "SYSTEM",
  CUSTOMER: "CUSTOMER",
  PUBLIC: "PUBLIC",
} as const;
export const ActivityActorTypeSchema = z.enum(ActivityActorType);
export type ActivityActorType = z.infer<typeof ActivityActorTypeSchema>;

/** Merchant view of one audit event. Operator-internal actions are not listed. */
export const AccountActivityEventSchema = z.looseObject({
  id: z.string(),
  occurred_at: InstantSchema,
  action: z.string(),
  category: ActivityCategorySchema,
  outcome: ActivityOutcomeSchema,
  severity: ActivitySeveritySchema,
  description: z.string(),
  /** `id` is set only for the account's own API keys; other actor ids stay hidden. Operator actions show as the platform. */
  actor: z.object({
    type: ActivityActorTypeSchema,
    id: z.string().nullable(),
    label: z.string().nullable(),
  }),
  resource: z.object({
    type: z.string(),
    id: z.string().nullable(),
    label: z.string().nullable(),
  }),
  target: z.object({ type: z.string(), id: z.string().nullable() }).nullable(),
  permission: z.string().nullable(),
  reason: z.string().nullable(),
  changes: z.array(z.object({ path: z.string(), before: z.unknown(), after: z.unknown() })).nullable(),
  request_id: z.string().nullable(),
});
export type AccountActivityEvent = z.infer<typeof AccountActivityEventSchema>;

/** Cursor page. Pass `next_cursor` as `starting_after` to continue; `null` means no more entries. */
export const AccountActivityPageSchema = z.looseObject({
  entries: z.array(AccountActivityEventSchema),
  next_cursor: z.string().nullable(),
});
export type AccountActivityPage = z.infer<typeof AccountActivityPageSchema>;

export const ListAccountActivityParamsSchema = z.strictObject({
  /** Exact action name, for example `payment_link.create`. */
  action: z.string().min(1).optional(),
  resource_type: z.string().min(1).optional(),
  resource_id: z.string().min(1).optional(),
  /** ISO 8601 with an offset, for example `2026-01-01T00:00:00Z`. */
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  /** Cursor from `next_cursor`: a decimal string. */
  starting_after: z.string().regex(/^\d+$/).optional(),
  /** 1 to 100. The API default is 50. */
  limit: z.number().int().min(1).max(100).optional(),
  /** Any of these types matches. Sent comma-separated. */
  actor_type: z.array(ActivityActorTypeSchema).min(1).max(8).optional(),
  actor_id: z.string().min(1).max(200).optional(),
});
export type ListAccountActivityParams = z.input<typeof ListAccountActivityParamsSchema>;
