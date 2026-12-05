import { Resource } from "../../core/resource";
import type { MutationOptions, RequestOptions } from "../../core/schemas";
import {
  ExportReportParamsSchema,
  GetPaymentsSummaryParamsSchema,
  PaymentsSummarySchema,
  ReportExportSchema,
  type ExportReportParams,
  type GetPaymentsSummaryParams,
  type PaymentsSummary,
  type ReportExport,
} from "./schemas";

export class ReportsResource extends Resource {
  /** Volume, refunds and disputes per currency, with a zero-filled daily series. Reads at most 366 days. */
  paymentsSummary(params: GetPaymentsSummaryParams = {}, options: RequestOptions = {}): Promise<PaymentsSummary> {
    const query = this.input(GetPaymentsSummaryParamsSchema, params, "reports.paymentsSummary params");
    return this.http.data({ method: "GET", path: "/v1/reports/payments-summary", query, ...options }, PaymentsSummarySchema);
  }

  /** One dataset as CSV text. Refused when the range has more than 20000 rows. `account_id` is a query parameter. */
  export(params: ExportReportParams, options: MutationOptions = {}): Promise<ReportExport> {
    const { account_id, ...body } = this.input(ExportReportParamsSchema, params, "reports.export params");
    return this.http.data({ method: "POST", path: "/v1/reports/export", query: { account_id }, body, ...options }, ReportExportSchema);
  }
}
