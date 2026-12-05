import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreatePaymentLinkParamsSchema,
  ListPaymentLinksParamsSchema,
  OpenPaymentLinkParamsSchema,
  PaymentLinkOpenResultSchema,
  PaymentLinkSchema,
  PaymentLinkStatsSchema,
  UpdatePaymentLinkParamsSchema,
  type CreatePaymentLinkParams,
  type ListPaymentLinksParams,
  type OpenPaymentLinkParams,
  type PaymentLink,
  type PaymentLinkOpenResult,
  type PaymentLinkStats,
  type UpdatePaymentLinkParams,
} from "./schemas";

export class PaymentLinksResource extends Resource {
  /** `account_id` is a query parameter; omit it with an API key. */
  create(params: CreatePaymentLinkParams, options: MutationOptions = {}): Promise<PaymentLink> {
    const { account_id, ...body } = this.input(CreatePaymentLinkParamsSchema, params, "paymentLinks.create params");
    return this.http.data({ method: "POST", path: "/v1/payment-links", query: { account_id }, body, ...options }, PaymentLinkSchema);
  }

  retrieve(paymentLinkId: string, options: RequestOptions = {}): Promise<PaymentLink> {
    return this.http.data(
      { method: "GET", path: `/v1/payment-links/${this.id(paymentLinkId, "paymentLinkId")}`, ...options },
      PaymentLinkSchema,
    );
  }

  list(params: ListPaymentLinksParams = {}, options: RequestOptions = {}): Promise<Page<PaymentLink>> {
    const query = this.input(ListPaymentLinksParamsSchema, params, "paymentLinks.list params");
    return this.http.page({ method: "GET", path: "/v1/payment-links", query, ...options }, PaymentLinkSchema);
  }

  update(paymentLinkId: string, params: UpdatePaymentLinkParams, options: MutationOptions = {}): Promise<PaymentLink> {
    const id = this.id(paymentLinkId, "paymentLinkId");
    const body = this.input(UpdatePaymentLinkParamsSchema, params, "paymentLinks.update params");
    return this.http.data({ method: "PATCH", path: `/v1/payment-links/${id}`, body, ...options }, PaymentLinkSchema);
  }

  /** Stops new checkouts. The link stays readable. */
  archive(paymentLinkId: string, options: MutationOptions = {}): Promise<PaymentLink> {
    const id = this.id(paymentLinkId, "paymentLinkId");
    return this.http.data({ method: "POST", path: `/v1/payment-links/${id}/archive`, ...options }, PaymentLinkSchema);
  }

  /** Creates a checkout session from an active link. The link must be `ACTIVE`, not expired, and `FIXED` or `CUSTOMER_INPUT`. */
  open(paymentLinkId: string, params: OpenPaymentLinkParams = {}, options: MutationOptions = {}): Promise<PaymentLinkOpenResult> {
    const id = this.id(paymentLinkId, "paymentLinkId");
    const body = this.input(OpenPaymentLinkParamsSchema, params, "paymentLinks.open params");
    return this.http.data({ method: "POST", path: `/v1/payment-links/${id}/open`, body, ...options }, PaymentLinkOpenResultSchema);
  }

  stats(paymentLinkId: string, options: RequestOptions = {}): Promise<PaymentLinkStats> {
    return this.http.data(
      { method: "GET", path: `/v1/payment-links/${this.id(paymentLinkId, "paymentLinkId")}/stats`, ...options },
      PaymentLinkStatsSchema,
    );
  }
}
