import { z } from "zod";
import { IdSchema } from "../../core/schemas";

export const BillingCollectionBehavior = { AUTO_CHARGE: "auto_charge", EMAIL: "email", MANUAL: "manual" } as const;
export const BillingCollectionBehaviorSchema = z.enum(BillingCollectionBehavior);
export type BillingCollectionBehavior = z.infer<typeof BillingCollectionBehaviorSchema>;

export const BillingDunningEndAction = { CANCEL: "cancel", MARK_UNPAID: "mark_unpaid", KEEP_PAST_DUE: "keep_past_due" } as const;
export const BillingDunningEndActionSchema = z.enum(BillingDunningEndAction);
export type BillingDunningEndAction = z.infer<typeof BillingDunningEndActionSchema>;

export const BillingTrialEndAction = { CANCEL: "cancel", CREATE_INVOICE: "create_invoice" } as const;
export const BillingTrialEndActionSchema = z.enum(BillingTrialEndAction);
export type BillingTrialEndAction = z.infer<typeof BillingTrialEndActionSchema>;

export const BillingProrationBehavior = { NONE: "none", CREATE_PRORATIONS: "create_prorations", ALWAYS_INVOICE: "always_invoice" } as const;
export const BillingProrationBehaviorSchema = z.enum(BillingProrationBehavior);
export type BillingProrationBehavior = z.infer<typeof BillingProrationBehaviorSchema>;

/* ---------- field rules, shared by the response and the patch ---------- */

const collectionFields = {
  default_behavior: BillingCollectionBehaviorSchema,
  /** Days after finalization. */
  days_until_due: z.number().int().min(0).max(365),
};
const dunningFields = {
  /** Days to wait before each retry; the length is the retry count. */
  retry_schedule_days: z.array(z.number().int().min(1).max(60)).max(8),
  end_action: BillingDunningEndActionSchema,
  retry_hard_declines: z.boolean(),
  continue_renewals_while_past_due: z.boolean(),
};
const trialFields = {
  end_without_payment_method: BillingTrialEndActionSchema,
  reminder_days_before: z.number().int().min(0).max(30),
};
const renewalFields = { reminder_days_before: z.number().int().min(0).max(60) };
const prorationFields = { default_behavior: BillingProrationBehaviorSchema };
const invoiceFields = { number_prefix: z.string().regex(/^[A-Z0-9][A-Z0-9-]{0,11}$/) };
const customerEmailFields = {
  enabled: z.boolean(),
  invoice_sent: z.boolean(),
  payment_failed: z.boolean(),
  receipt: z.boolean(),
  trial_ending: z.boolean(),
  upcoming_renewal: z.boolean(),
  subscription_canceled: z.boolean(),
};

/* ---------- response ---------- */

export const BillingSettingsSchema = z.looseObject({
  collection: z.looseObject(collectionFields),
  dunning: z.looseObject(dunningFields),
  trial: z.looseObject(trialFields),
  renewal: z.looseObject(renewalFields),
  proration: z.looseObject(prorationFields),
  invoice: z.looseObject(invoiceFields),
  customer_emails: z.looseObject(customerEmailFields),
});
export type BillingSettings = z.infer<typeof BillingSettingsSchema>;

/* ---------- request parameters ---------- */

const accountIdParam = IdSchema.optional();

export const RetrieveBillingSettingsParamsSchema = z.strictObject({
  /** Defaults to the account of the API key. */
  account_id: accountIdParam,
});
export type RetrieveBillingSettingsParams = z.input<typeof RetrieveBillingSettingsParamsSchema>;

/**
 * Partial update: omitted sections keep their current values. Inside a section you send, give every field you want to
 * keep: the API currently resets the fields left out of a sent section to their defaults.
 */
export const UpdateBillingSettingsParamsSchema = z.strictObject({
  account_id: accountIdParam,
  collection: z.strictObject(collectionFields).partial().optional(),
  dunning: z.strictObject(dunningFields).partial().optional(),
  trial: z.strictObject(trialFields).partial().optional(),
  renewal: z.strictObject(renewalFields).partial().optional(),
  proration: z.strictObject(prorationFields).partial().optional(),
  invoice: z.strictObject(invoiceFields).partial().optional(),
  customer_emails: z.strictObject(customerEmailFields).partial().optional(),
});
export type UpdateBillingSettingsParams = z.input<typeof UpdateBillingSettingsParamsSchema>;
