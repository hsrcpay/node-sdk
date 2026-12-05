import { z } from "zod";
import { CurrencySchema, IdSchema } from "../../core/schemas";

export const ReportType = { PAYMENTS: "payments", REFUNDS: "refunds", DISPUTES: "disputes" } as const;
export const ReportTypeSchema = z.enum(ReportType);
export type ReportType = z.infer<typeof ReportTypeSchema>;

/* ---------- responses ---------- */

/** One UTC day. */
export const ReportDailyPointSchema = z.object({
  /** `YYYY-MM-DD`, UTC. */
  date: z.string(),
  gross_volume: z.number().int(),
  refunded_amount: z.number().int(),
  net_volume: z.number().int(),
  payment_count: z.number().int().nonnegative(),
});
export type ReportDailyPoint = z.infer<typeof ReportDailyPointSchema>;

/** Minor units throughout. `net_volume` is `gross_volume` minus `refunded_amount` minus `dispute_lost_amount`. */
export const ReportCurrencySummarySchema = z.object({
  currency: CurrencySchema,
  gross_volume: z.number().int(),
  payment_count: z.number().int().nonnegative(),
  refunded_amount: z.number().int(),
  refund_count: z.number().int().nonnegative(),
  disputed_amount: z.number().int(),
  dispute_count: z.number().int().nonnegative(),
  dispute_lost_amount: z.number().int(),
  net_volume: z.number().int(),
  series: z.array(ReportDailyPointSchema),
});
export type ReportCurrencySummary = z.infer<typeof ReportCurrencySummarySchema>;

export const PaymentsSummarySchema = z.looseObject({
  /** `YYYY-MM-DD`, UTC, first day of the range. */
  start: z.string(),
  /** `YYYY-MM-DD`, UTC, last day of the range. */
  end: z.string(),
  currencies: z.array(ReportCurrencySummarySchema),
});
export type PaymentsSummary = z.infer<typeof PaymentsSummarySchema>;

export const ReportExportSchema = z.looseObject({
  type: ReportTypeSchema,
  filename: z.string(),
  content_type: z.string(),
  /** The whole CSV document as text. */
  content: z.string(),
  row_count: z.number().int().nonnegative(),
});
export type ReportExport = z.infer<typeof ReportExportSchema>;

/* ---------- request parameters ---------- */

const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

/** Both ends included, at most 366 days, `from` not after `to`. Checked only when both are given. */
function refineDateRange(value: { from?: string | undefined; to?: string | undefined }, ctx: z.RefinementCtx): void {
  if (value.from === undefined || value.to === undefined) return;
  const from = Date.parse(`${value.from}T00:00:00Z`);
  const to = Date.parse(`${value.to}T00:00:00Z`);
  if (from > to) {
    ctx.addIssue({ code: "custom", path: ["from"], message: "from must not be after to" });
    return;
  }
  const days = (to - from) / DAY_MS + 1;
  if (days > MAX_RANGE_DAYS) {
    ctx.addIssue({ code: "custom", path: ["to"], message: `the range must not exceed ${MAX_RANGE_DAYS} days` });
  }
}

const dateField = z.iso.date();

export const GetPaymentsSummaryParamsSchema = z
  .strictObject({
    /** Defaults to the account of the API key. */
    account_id: IdSchema.optional(),
    /** First UTC day. Defaults to 30 days ending on `to`. */
    from: dateField.optional(),
    /** Last UTC day, included. Defaults to today. */
    to: dateField.optional(),
    currency: CurrencySchema.optional(),
  })
  .superRefine(refineDateRange);
export type GetPaymentsSummaryParams = z.input<typeof GetPaymentsSummaryParamsSchema>;

export const ExportReportParamsSchema = z
  .strictObject({
    account_id: IdSchema.optional(),
    type: ReportTypeSchema,
    /** First UTC day. Defaults to 30 days ending on `to`. */
    from: dateField.optional(),
    /** Last UTC day, included. Defaults to today. */
    to: dateField.optional(),
    currency: CurrencySchema.optional(),
  })
  .superRefine(refineDateRange);
export type ExportReportParams = z.input<typeof ExportReportParamsSchema>;
